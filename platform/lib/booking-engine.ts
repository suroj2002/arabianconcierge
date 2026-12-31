// ============================================================
// Unified Booking & Dual-Payment Engine
// Supports:
//  - Mode A: Automated Stripe / Ziina UAE API Checkout + Signed Webhook Lock
//  - Mode B: Operator Payment Link + 15-Min Hold + Telegram 1-Click SMS Shield
//  - Live Pitch / Sandbox Mode: Instant Live Deposit Lock & Voucher (zero keys needed)
// ============================================================
import crypto from 'crypto'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import {
  createBookingCheckoutSession,
  createZiinaPaymentIntent,
  isStripeConfigured,
  isZiinaConfigured,
} from '@/lib/stripe/server'
import { sendTelegramNotification } from '@/lib/telegram/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import {
  appendBookingToAdminBlob,
  findConflictingBlobBooking,
  updateBookingInAdminBlob,
} from '@/lib/admin-state-store'
import { computeBookingWindowMs } from '@/lib/booking-overlap'
import { signBookingVerificationToken } from '@/lib/utils/verify-token'
import { calculatePrice } from '@/lib/utils/price'
import { bookingFormSchema } from '@/lib/utils/validation'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import type { OperatorPaymentMode } from '@/lib/types/database'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface ExecuteBookingContext {
  body: unknown
  origin: string
  userAgent?: string | null
  referer?: string | null
  ip?: string | null
}

export async function executeBookingRequest(ctx: ExecuteBookingContext) {
  const validation = bookingFormSchema.safeParse(ctx.body)
  if (!validation.success) {
    return {
      status: 400,
      payload: {
        success: false,
        error: validation.error.issues[0]?.message || 'Invalid booking details',
        details: validation.error.flatten(),
      },
    }
  }

  const input = validation.data
  const lang = input.lang || 'en'
  const hasDb = isServiceSupabaseConfigured() && UUID_RE.test(input.itemId)

  // ------------------------------------------------------------------
  // PATH 1: Supabase Database-Backed Operator & Item
  // ------------------------------------------------------------------
  if (hasDb) {
    const supabase = createServiceClient()

    const { data: item, error: itemError } = await supabase
      .from('items')
      .select(`
        *,
        operators!inner (
          id,
          brand_name,
          whatsapp,
          telegram_chat_id,
          payment_mode,
          payment_link_url,
          stripe_account_id,
          commission_rate,
          is_active,
          market,
          niche
        )
      `)
      .eq('id', input.itemId)
      .single()

    if (itemError || !item) {
      return { status: 404, payload: { success: false, error: 'Selected item was not found' } }
    }

    const op = item.operators as {
      id: string
      brand_name: string
      whatsapp: string
      telegram_chat_id: string | null
      payment_mode: OperatorPaymentMode | null
      payment_link_url: string | null
      stripe_account_id: string | null
      commission_rate: number | null
      is_active: boolean
      market: string
      niche: string
    }

    if (!op.is_active) {
      return { status: 403, payload: { success: false, error: 'Operator catalog is currently paused' } }
    }

    const { data: available } = await supabase.rpc('check_availability', {
      p_item_id: input.itemId,
      p_start_date: input.startDate,
      p_end_date: input.endDate,
      p_unit_index: 0,
    })

    if (!available) {
      return {
        status: 409,
        payload: {
          success: false,
          error: 'This slot is already locked for the selected date. Please pick another date or vehicle/yacht.',
          code: 'NOT_AVAILABLE',
        },
      }
    }

    const [{ data: marketData }, { data: nicheData }] = await Promise.all([
      supabase.from('markets').select('vat_rate, currency').eq('id', op.market).single(),
      supabase.from('niches').select('durations').eq('id', op.niche).single(),
    ])

    const vatRate = Number(marketData?.vat_rate ?? item.vat_rate ?? 0)
    const currency = String(marketData?.currency ?? item.currency ?? 'AED')
    const durationOption = (nicheData?.durations as Array<{ value: string; mult: number }> | undefined)?.find(
      (d) => d.value === input.durationValue
    )
    const durationMultiplier = Number(durationOption?.mult ?? 1)

    const priceCalc = calculatePrice({
      basePriceCents: item.base_price_cents,
      durationMultiplier,
      vatRate,
      currency,
      locale: lang,
    })

    // Resolve desired payment flow
    const effectivePaymentLink = input.paymentLinkUrl || op.payment_link_url || null
    const operatorMode: OperatorPaymentMode = op.payment_mode || 'sandbox'

    const stripeOn = isStripeConfigured()
    const ziinaOn = isZiinaConfigured()

    // Payment resolution (selling-safe: never fake-confirm a deposit the client asked to pay online):
    //  - explicit sandbox request -> sandbox (UI never sends this; API tests/admin pitch only)
    //  - client chose "pay online" -> operator's configured gateway, else any configured
    //    gateway (Ziina first for UAE local rails), else operator payment link, else 503
    //  - client chose payment link -> payment_link when a link exists
    //  - no choice -> operator mode, then any configured gateway, then link, sandbox last
    let resolvedMode: 'stripe' | 'ziina' | 'payment_link' | 'sandbox' | null = null
    if (input.paymentChoice === 'sandbox_test') {
      resolvedMode = 'sandbox'
    } else if (input.paymentChoice === 'deposit_online') {
      if (operatorMode === 'ziina' && ziinaOn) resolvedMode = 'ziina'
      else if (operatorMode === 'stripe' && stripeOn) resolvedMode = 'stripe'
      else if (ziinaOn) resolvedMode = 'ziina'
      else if (stripeOn) resolvedMode = 'stripe'
      else if (effectivePaymentLink) resolvedMode = 'payment_link'
    } else if (input.paymentChoice === 'payment_link_hold' && effectivePaymentLink) {
      resolvedMode = 'payment_link'
    } else if (operatorMode === 'ziina' && ziinaOn) {
      resolvedMode = 'ziina'
    } else if (operatorMode === 'stripe' && stripeOn) {
      resolvedMode = 'stripe'
    } else if (operatorMode === 'payment_link' && effectivePaymentLink) {
      resolvedMode = 'payment_link'
    } else if (ziinaOn) {
      resolvedMode = 'ziina'
    } else if (stripeOn) {
      resolvedMode = 'stripe'
    } else if (effectivePaymentLink) {
      resolvedMode = 'payment_link'
    } else if (operatorMode === 'sandbox') {
      resolvedMode = 'sandbox'
    }

    if (!resolvedMode) {
      return {
        status: 503,
        payload: {
          success: false,
          code: 'PAYMENT_NOT_CONFIGURED',
          error: 'Online payment is not configured for this operator yet. Please continue on WhatsApp.',
          data: { fallbackPaymentLinkUrl: effectivePaymentLink },
        },
      }
    }

    const holdExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    const gatewayHoldExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    const initialStatus =
      resolvedMode === 'payment_link'
        ? 'awaiting_verification'
        : resolvedMode === 'sandbox'
        ? 'deposit_paid'
        : 'pending'

    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .insert({
        operator_id: item.operator_id,
        item_id: input.itemId,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_email: input.customerEmail || null,
        extra_info: input.extraInfo || null,
        start_date: input.startDate,
        end_date: input.endDate,
        start_time: input.startTime,
        duration_value: input.durationValue,
        duration_multiplier: durationMultiplier,
        base_price_cents: priceCalc.basePriceCents,
        vat_cents: priceCalc.vatCents,
        total_cents: priceCalc.totalCents,
        deposit_cents: priceCalc.depositCents,
        currency,
        payment_status: initialStatus,
        payment_type: 'deposit',
        payment_method: resolvedMode,
        hold_expires_at:
          resolvedMode === 'payment_link'
            ? holdExpiresAt
            : resolvedMode === 'stripe' || resolvedMode === 'ziina'
            ? gatewayHoldExpiresAt
            : null,
        confirmed_by_operator: resolvedMode === 'sandbox',
        confirmed_at: resolvedMode === 'sandbox' ? new Date().toISOString() : null,
        metadata: {
          user_agent: ctx.userAgent || null,
          referer: ctx.referer || null,
          ip: ctx.ip || null,
          lang,
          // Client-provided context (informational; payment proof still comes only from webhook/bank SMS)
          variant_label: input.variantLabel || null,
          payment_reference: input.paymentReference || null,
          ai_chat_summary: input.aiChatSummary ? input.aiChatSummary.slice(0, 1500) : null,
        },
      })
      .select()
      .single()

    if (bookingError || !booking) {
      console.error('Booking insert error:', bookingError)
      return { status: 500, payload: { success: false, error: 'Failed to save booking' } }
    }

    const refCode = booking.id.slice(0, 8).toUpperCase()
    const opWaDigits = (input.operatorWhatsApp || op.whatsapp || '').replace(/\D/g, '')

    // Mode A1 / A2: Automated Gateway Redirect (Stripe or Ziina)
    if (resolvedMode === 'stripe' || resolvedMode === 'ziina') {
      // Alert operator of hot lead starting checkout so nighttime/abandoned leads are never lost
      await sendTelegramNotification({
        type: 'abandoned_lead',
        operatorId: op.id,
        operatorBrand: op.brand_name,
        operatorWhatsApp: op.whatsapp,
        operatorTelegramChatId: op.telegram_chat_id,
        booking: {
          id: booking.id,
          itemName: item.name,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          startDate: input.startDate,
          startTime: input.startTime,
          totalCents: priceCalc.totalCents,
          depositCents: priceCalc.depositCents,
          currency,
          extraInfo: input.extraInfo,
          variantLabel: input.variantLabel || null,
          paymentReference: input.paymentReference || null,
          aiChatSummary: input.aiChatSummary || null,
        },
      })

      // If the gateway call fails, never leave an orphan 'pending' booking:
      // mark it failed and tell the client to use the operator payment link / WhatsApp instead.
      const failGateway = async () => {
        await supabase
          .from('bookings')
          .update({ payment_status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', booking.id)
        return {
          status: 502,
          payload: {
            success: false,
            code: 'PAYMENT_GATEWAY_UNAVAILABLE',
            error: 'Payment provider is temporarily unavailable. Please use the operator payment link or WhatsApp.',
            data: { fallbackPaymentLinkUrl: effectivePaymentLink, bookingId: booking.id, refCode },
          },
        }
      }

      if (resolvedMode === 'ziina') {
        const successUrl = `${ctx.origin}/booking/success?provider=ziina&booking_id=${booking.id}`
        const cancelUrl = `${ctx.origin}/booking/cancel?booking_id=${booking.id}`
        let ziinaIntent: Awaited<ReturnType<typeof createZiinaPaymentIntent>>
        try {
          ziinaIntent = await createZiinaPaymentIntent({
            bookingId: booking.id,
            itemName: item.name,
            amountCents: priceCalc.depositCents,
            currency,
            successUrl,
            cancelUrl,
          })
        } catch (gatewayErr) {
          console.error('Ziina intent creation failed:', gatewayErr)
          return failGateway()
        }

        await supabase
          .from('bookings')
          .update({
            stripe_session_id: ziinaIntent.id,
            stripe_checkout_url: ziinaIntent.redirectUrl,
          })
          .eq('id', booking.id)

        // 30-min hold block so a second client cannot pay for the same slot during checkout.
        // confirm_booking_payment (webhook) upgrades this hold to a permanent 'booked' block.
        await supabase.from('availability_blocks').insert({
          item_id: input.itemId,
          unit_index: 0,
          start_date: input.startDate,
          end_date: input.endDate,
          start_time: input.startTime,
          end_time: input.startTime,
          reason: 'hold',
          booking_id: booking.id,
          expires_at: gatewayHoldExpiresAt,
          notes: '30-min online checkout hold (Ziina)',
        })

        return {
          status: 200,
          payload: {
            success: true,
            data: {
              mode: 'redirect',
              provider: 'ziina',
              url: ziinaIntent.redirectUrl,
              checkoutUrl: ziinaIntent.redirectUrl,
              bookingId: booking.id,
              refCode,
              sessionId: ziinaIntent.id,
              priceCalculation: priceCalc.formatted,
            },
          },
        }
      }

      // Stripe
      const successUrl = `${ctx.origin}/booking/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${booking.id}`
      const cancelUrl = `${ctx.origin}/booking/cancel?booking_id=${booking.id}`

      let session: Awaited<ReturnType<typeof createBookingCheckoutSession>>
      try {
        session = await createBookingCheckoutSession({
          bookingId: booking.id,
          operatorId: item.operator_id,
          itemName: item.name,
          itemDescription: `${item.name} · ${input.startDate} ${input.startTime} · ${input.durationValue}`,
          amountCents: priceCalc.depositCents,
          currency,
          successUrl,
          cancelUrl,
          customerEmail: input.customerEmail || undefined,
          stripeAccountId: op.stripe_account_id || undefined,
          applicationFeePercent: op.commission_rate ? Number(op.commission_rate) * 100 : 0,
        })
      } catch (gatewayErr) {
        console.error('Stripe checkout creation failed:', gatewayErr)
        return failGateway()
      }

      await supabase
        .from('bookings')
        .update({
          stripe_session_id: session.id,
          stripe_checkout_url: session.url,
        })
        .eq('id', booking.id)

      // 30-min hold block so a second client cannot pay for the same slot during checkout.
      await supabase.from('availability_blocks').insert({
        item_id: input.itemId,
        unit_index: 0,
        start_date: input.startDate,
        end_date: input.endDate,
        start_time: input.startTime,
        end_time: input.startTime,
        reason: 'hold',
        booking_id: booking.id,
        expires_at: gatewayHoldExpiresAt,
        notes: '30-min online checkout hold (Stripe)',
      })

      return {
        status: 200,
        payload: {
          success: true,
          data: {
            mode: 'redirect',
            provider: 'stripe',
            url: session.url,
            checkoutUrl: session.url,
            bookingId: booking.id,
            refCode,
            sessionId: session.id,
            priceCalculation: priceCalc.formatted,
          },
        },
      }
    }

    // Mode B: Operator's Static Payment Link + 15-Minute Hold + 1-Click Telegram SMS Verification
    if (resolvedMode === 'payment_link' && effectivePaymentLink) {
      const confirmToken = signBookingVerificationToken(booking.id, 'confirm')
      const rejectToken = signBookingVerificationToken(booking.id, 'reject')

      await supabase
        .from('bookings')
        .update({ verification_token: confirmToken })
        .eq('id', booking.id)

      await supabase.from('availability_blocks').insert({
        item_id: input.itemId,
        unit_index: 0,
        start_date: input.startDate,
        end_date: input.endDate,
        start_time: input.startTime,
        end_time: input.startTime,
        reason: 'hold',
        booking_id: booking.id,
        expires_at: holdExpiresAt,
        notes: '15-min deposit verification hold',
      })

      const confirmUrl = `${ctx.origin}/api/telegram/verify?booking_id=${booking.id}&action=confirm&token=${confirmToken}`
      const rejectUrl = `${ctx.origin}/api/telegram/verify?booking_id=${booking.id}&action=reject&token=${rejectToken}`

      await sendTelegramNotification({
        type: 'booking_hold_verification',
        operatorId: op.id,
        operatorBrand: op.brand_name,
        operatorWhatsApp: op.whatsapp,
        operatorTelegramChatId: op.telegram_chat_id,
        verifyUrls: { confirmUrl, rejectUrl },
        booking: {
          id: booking.id,
          itemName: item.name,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          startDate: input.startDate,
          startTime: input.startTime,
          totalCents: priceCalc.totalCents,
          depositCents: priceCalc.depositCents,
          currency,
          extraInfo: input.extraInfo,
          variantLabel: input.variantLabel || null,
          paymentReference: input.paymentReference || null,
          aiChatSummary: input.aiChatSummary || null,
        },
      })

      const waUrl = opWaDigits
        ? `https://wa.me/${opWaDigits}?text=${encodeURIComponent(
            `Hello ${op.brand_name}! I initiated 20% deposit (${priceCalc.formatted.deposit}) for ${item.name} on ${input.startDate} at ${input.startTime}. Booking Ref: #${refCode}`
          )}`
        : null

      return {
        status: 200,
        payload: {
          success: true,
          data: {
            mode: 'payment_link_hold',
            paymentLinkUrl: effectivePaymentLink,
            bookingId: booking.id,
            refCode,
            holdExpiresAt,
            itemName: item.name,
            operatorBrand: op.brand_name,
            whatsappUrl: waUrl,
            priceCalculation: priceCalc.formatted,
          },
        },
      }
    }

    // Mode C: Live Sandbox Lock (DB-persisted instant lock)
    await supabase.from('availability_blocks').insert({
      item_id: input.itemId,
      unit_index: 0,
      start_date: input.startDate,
      end_date: input.endDate,
      start_time: input.startTime,
      end_time: input.startTime,
      reason: 'booked',
      booking_id: booking.id,
      notes: 'Live system test lock',
    })
    await supabase.rpc('decrement_available_units', { p_item_id: input.itemId })

    await sendTelegramNotification({
      type: 'booking_confirmed',
      operatorId: op.id,
      operatorBrand: op.brand_name,
      operatorWhatsApp: op.whatsapp,
      operatorTelegramChatId: op.telegram_chat_id,
      booking: {
        id: booking.id,
        itemName: item.name,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        startDate: input.startDate,
        startTime: input.startTime,
        totalCents: priceCalc.totalCents,
        depositCents: priceCalc.depositCents,
        currency,
        extraInfo: input.extraInfo,
        variantLabel: input.variantLabel || null,
        paymentReference: input.paymentReference || null,
        aiChatSummary: input.aiChatSummary || null,
      },
    })

    const waUrl = opWaDigits
      ? `https://wa.me/${opWaDigits}?text=${encodeURIComponent(
          `Confirmed Reservation #${refCode} — ${item.name} on ${input.startDate} at ${input.startTime}. Client: ${input.customerName} (${input.customerPhone}). 20% Deposit Locked: ${priceCalc.formatted.deposit}`
        )}`
      : null

    return {
      status: 200,
      payload: {
        success: true,
        data: {
          mode: 'instant_locked',
          bookingId: booking.id,
          refCode,
          itemName: item.name,
          operatorBrand: op.brand_name,
          whatsappUrl: waUrl,
          priceCalculation: priceCalc.formatted,
        },
      },
    }
  }

  // ------------------------------------------------------------------
  // PATH 2: Live Pitch / Zero-Config Fallback Catalog Mode
  // Works out of the box when pitching operators via ?niche=&market=&brand=&wa=&paylink=
  // ------------------------------------------------------------------
  const { market, niche, items } = getFallbackCatalog(input.niche, input.market)
  const item = items.find((i) => i.id === input.itemId) || items[0]

  if (!item) {
    return { status: 404, payload: { success: false, error: 'Catalog item not found' } }
  }

  if (item.status !== 'available') {
    return {
      status: 409,
      payload: {
        success: false,
        error: 'This slot is currently reserved. Please select another available option from the fleet.',
        code: 'NOT_AVAILABLE',
      },
    }
  }

  // Enforce server-side double-payment, time-range overlap & buffer protection on physical resource
  const prepBufferMin = Math.max(0, Number(process.env.BOOKING_BUFFER_MINUTES || 0))
  const slotConflict = await findConflictingBlobBooking({
    itemId: item.id,
    variantId: input.variantId || null,
    startDate: input.startDate,
    endDate: input.endDate,
    startTime: input.startTime,
    durationValue: input.durationValue,
    market: market.id,
    bufferMinutes: prepBufferMin,
  })
  if (slotConflict) {
    const conflictError =
      lang === 'ru'
        ? slotConflict.reason === 'paid'
          ? 'Этот слот и цвет уже оплачены и забронированы на выбранную дату. Пожалуйста, выберите другой доступный цвет или дату.'
          : 'Этот слот сейчас оформляется другим клиентом (бронь 15 минут). Пожалуйста, выберите другой цвет или дату.'
        : lang === 'ar'
        ? slotConflict.reason === 'paid'
          ? 'هذا الموعد واللون محجوزان ومدفوعان بالفعل للتاريخ المحدد. يرجى اختيار لون آخر متاح أو تاريخ آخر.'
          : 'هذا الموعد قيد الدفع حالياً من عميل آخر (حجز مؤقت 15 دقيقة). يرجى اختيار لون أو تاريخ آخر.'
        : slotConflict.reason === 'paid'
        ? 'This slot and edition are already paid and locked for the selected date. Please pick another open color/edition or date.'
        : 'This slot is currently in active checkout by another guest (15-min hold). Please pick another open color/edition or date.'

    return {
      status: 409,
      payload: {
        success: false,
        error: conflictError,
        code: 'NOT_AVAILABLE',
      },
    }
  }

  const durationOption = niche.durations.find((d) => d.value === input.durationValue) || niche.durations[0]
  const priceCalc = calculatePrice({
    basePriceCents: item.basePriceCents,
    durationMultiplier: durationOption.mult,
    vatRate: market.vatRate,
    currency: market.currency,
    locale: lang,
  })

  const bookingId = crypto.randomUUID()
  const refCode = bookingId.slice(0, 8).toUpperCase()
  const brandName = input.brandName || niche.defaultBrand
  const waDigits = (input.operatorWhatsApp || market.defaultWhatsApp).replace(/\D/g, '')
  const variantText = input.variantLabel ? ` (${input.variantLabel})` : ''
  const effectivePayLink = input.paymentLinkUrl || null

  // Build complete localized WhatsApp summary with client inputs, color/unit, receipt, and AI chat history
  const waLines = [
    lang === 'ru'
      ? `✅ ЗАЯВКА НА БРОНЬ #${refCode} (${brandName})`
      : lang === 'ar'
      ? `✅ طلب حجز مؤكد #${refCode} (${brandName})`
      : `✅ RESERVATION REQUEST #${refCode} (${brandName})`,
    `${lang === 'ru' ? 'Модель' : lang === 'ar' ? 'الخيار' : 'Selection'}: ${item.name}${variantText}`,
    `${lang === 'ru' ? 'Дата и время' : lang === 'ar' ? 'التاريخ والوقت' : 'Schedule'}: ${input.startDate} · ${input.startTime}`,
    `${lang === 'ru' ? 'Пакет' : lang === 'ar' ? 'الباقة' : 'Package'}: ${durationOption.label[lang]}`,
    `${lang === 'ru' ? 'Клиент' : lang === 'ar' ? 'العميل' : 'Client'}: ${input.customerName} (${input.customerPhone})`,
    input.extraInfo
      ? `${lang === 'ru' ? 'Детали' : lang === 'ar' ? 'التفاصيل' : 'Notes'}: ${input.extraInfo}`
      : '',
    `${lang === 'ru' ? 'Итого' : lang === 'ar' ? 'الإجمالي' : 'Total'}: ${priceCalc.formatted.total} | ${lang === 'ru' ? 'Депозит 20%' : lang === 'ar' ? 'العربون 20%' : '20% Deposit'}: ${priceCalc.formatted.deposit}`,
    input.paymentReference
      ? `${lang === 'ru' ? 'Чек / ID оплаты' : lang === 'ar' ? 'إيصال / مرجع الدفع' : 'Payment Receipt / Ref'}: ${input.paymentReference}`
      : '',
    input.aiChatSummary
      ? `\n🤖 ${lang === 'ru' ? 'История чата с AI-консьержем' : lang === 'ar' ? 'ملخص محادثة المساعد الذكي' : 'AI Concierge Chat History'}:\n${input.aiChatSummary.slice(0, 600)}`
      : '',
  ].filter(Boolean)

  const fullWhatsappUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(waLines.join('\n'))}`

  const bookingWindow = computeBookingWindowMs({
    startDate: input.startDate,
    endDate: input.endDate,
    startTime: input.startTime,
    durationValue: input.durationValue,
    market: market.id,
  })
  const bookingMode =
    process.env.BOOKING_MODE === 'request_to_book' ? 'request_to_book' : 'instant_booking'

  // Record booking into private Vercel Blob BEFORE online redirect or payment-link hold so /admin always tracks it!
  await appendBookingToAdminBlob({
    id: bookingId,
    item_id: item.id,
    resource_id: `${item.id}:${input.variantId || 'default'}`,
    variant_id: input.variantId || null,
    variant_label: input.variantLabel || null,
    operator_brand: brandName,
    operator_whatsapp: waDigits,
    customer_name: input.customerName,
    customer_phone: input.customerPhone,
    start_date: input.startDate,
    end_date: input.endDate,
    start_time: input.startTime,
    duration_value: input.durationValue,
    start_at_ms: bookingWindow.startMs,
    end_at_ms: bookingWindow.endMs,
    booking_mode: bookingMode,
    payment_flow: 'flow_a_broker',
    total_cents: priceCalc.totalCents,
    deposit_cents: priceCalc.depositCents,
    currency: market.currency,
    payment_status: 'awaiting_verification',
    extra_info:
      [input.variantLabel ? `Edition: ${input.variantLabel}` : '', input.extraInfo || '']
        .filter(Boolean)
        .join(' · ') || null,
    created_at: new Date().toISOString(),
    items: { name: `${item.name}${variantText}` },
  })

  // If the client chose "pay online now" (and booking mode allows instant online deposit), create a real hosted checkout (Stripe, else Ziina).
  // In request_to_book mode, do not collect an online deposit for an unconfirmed slot unless ALLOW_DEPOSIT_ON_REQUEST=true.
  const allowOnlineInMode =
    bookingMode === 'instant_booking' || process.env.ALLOW_DEPOSIT_ON_REQUEST === 'true'
  if (input.paymentChoice === 'deposit_online' && allowOnlineInMode) {
    try {
      const successUrl = `${ctx.origin}/booking/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${bookingId}`
      const cancelUrl = `${ctx.origin}/booking/cancel?booking_id=${bookingId}`

      if (isStripeConfigured()) {
        const session = await createBookingCheckoutSession({
          bookingId,
          operatorId: 'live-pitch',
          itemName: `${item.name}${variantText}`,
          itemDescription: `${brandName} · ${input.startDate} ${input.startTime} · ${durationOption.label.en}`,
          amountCents: priceCalc.depositCents,
          currency: market.currency,
          successUrl,
          cancelUrl,
          customerEmail: input.customerEmail || undefined,
        })

        await updateBookingInAdminBlob(bookingId, {
          stripe_session_id: session.id,
          stripe_payment_intent_id:
            typeof session.payment_intent === 'string' ? session.payment_intent : null,
        })

        return {
          status: 200,
          payload: {
            success: true,
            data: {
              mode: 'redirect',
              provider: 'stripe',
              url: session.url,
              checkoutUrl: session.url,
              bookingId,
              refCode,
              sessionId: session.id,
              priceCalculation: priceCalc.formatted,
            },
          },
        }
      }

      if (isZiinaConfigured()) {
        const ziinaSuccessUrl = `${ctx.origin}/booking/success?provider=ziina&booking_id=${bookingId}`
        const ziinaIntent = await createZiinaPaymentIntent({
          bookingId,
          itemName: `${item.name}${variantText}`,
          amountCents: priceCalc.depositCents,
          currency: market.currency,
          successUrl: ziinaSuccessUrl,
          cancelUrl,
        })

        await updateBookingInAdminBlob(bookingId, {
          stripe_session_id: ziinaIntent.id,
        })

        return {
          status: 200,
          payload: {
            success: true,
            data: {
              mode: 'redirect',
              provider: 'ziina',
              url: ziinaIntent.redirectUrl,
              checkoutUrl: ziinaIntent.redirectUrl,
              bookingId,
              refCode,
              sessionId: ziinaIntent.id,
              priceCalculation: priceCalc.formatted,
            },
          },
        }
      }
    } catch (gatewayErr) {
      console.error('Online checkout creation failed (fallback path), falling back to payment link:', gatewayErr)
    }
  }

  // Default Live 2-Step Flow: 15-Minute Hold + Official Payment Link + Anti-Fake Telegram Shield + Full WhatsApp Export
  const holdExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
  const confirmToken = signBookingVerificationToken(bookingId, 'confirm')
  const rejectToken = signBookingVerificationToken(bookingId, 'reject')
  const runtimeCfg = await getRuntimeSettings()

  await sendTelegramNotification({
    type: 'booking_hold_verification',
    operatorId: 'live-pitch',
    operatorBrand: brandName,
    operatorWhatsApp: waDigits,
    operatorTelegramChatId: runtimeCfg.telegram_chat_id || null,
    verifyUrls: {
      confirmUrl: `${ctx.origin}/api/telegram/verify?booking_id=${bookingId}&action=confirm&token=${confirmToken}&phone=${encodeURIComponent(input.customerPhone)}&name=${encodeURIComponent(input.customerName)}&item=${encodeURIComponent(`${item.name}${variantText}`)}&brand=${encodeURIComponent(brandName)}`,
      rejectUrl: `${ctx.origin}/api/telegram/verify?booking_id=${bookingId}&action=reject&token=${rejectToken}`,
    },
    booking: {
      id: bookingId,
      itemName: item.name,
      variantLabel: input.variantLabel || null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      startDate: input.startDate,
      startTime: input.startTime,
      totalCents: priceCalc.totalCents,
      depositCents: priceCalc.depositCents,
      currency: market.currency,
      extraInfo: input.extraInfo,
      paymentReference: input.paymentReference || null,
      aiChatSummary: input.aiChatSummary || null,
    },
  })

  return {
    status: 200,
    payload: {
      success: true,
      data: {
        mode: 'payment_link_hold',
        paymentLinkUrl: effectivePayLink,
        bookingId,
        refCode,
        holdExpiresAt,
        itemName: `${item.name}${variantText}`,
        operatorBrand: brandName,
        whatsappUrl: fullWhatsappUrl,
        priceCalculation: priceCalc.formatted,
      },
    },
  }
}
