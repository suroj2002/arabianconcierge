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

    let resolvedMode: 'stripe' | 'ziina' | 'payment_link' | 'sandbox' = 'sandbox'
    if (input.paymentChoice === 'sandbox_test') {
      resolvedMode = 'sandbox'
    } else if (input.paymentChoice === 'payment_link_hold' && effectivePaymentLink) {
      resolvedMode = 'payment_link'
    } else if (operatorMode === 'ziina' && isZiinaConfigured()) {
      resolvedMode = 'ziina'
    } else if (operatorMode === 'stripe' && isStripeConfigured()) {
      resolvedMode = 'stripe'
    } else if ((operatorMode === 'payment_link' || effectivePaymentLink) && effectivePaymentLink) {
      resolvedMode = 'payment_link'
    } else if (isStripeConfigured()) {
      resolvedMode = 'stripe'
    }

    const holdExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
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
        hold_expires_at: resolvedMode === 'payment_link' ? holdExpiresAt : null,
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

      if (resolvedMode === 'ziina') {
        const successUrl = `${ctx.origin}/booking/success?provider=ziina&booking_id=${booking.id}`
        const cancelUrl = `${ctx.origin}/booking/cancel?booking_id=${booking.id}`
        const ziinaIntent = await createZiinaPaymentIntent({
          bookingId: booking.id,
          itemName: item.name,
          amountCents: priceCalc.depositCents,
          currency,
          successUrl,
          cancelUrl,
        })

        await supabase
          .from('bookings')
          .update({
            stripe_session_id: ziinaIntent.id,
            stripe_checkout_url: ziinaIntent.redirectUrl,
          })
          .eq('id', booking.id)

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

      const session = await createBookingCheckoutSession({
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

      await supabase
        .from('bookings')
        .update({
          stripe_session_id: session.id,
          stripe_checkout_url: session.url,
        })
        .eq('id', booking.id)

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
  const defaultBrandSlug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'arabianconcierge'
  const effectivePayLink = input.paymentLinkUrl || `https://pay.ziina.com/${defaultBrandSlug}`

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

  // If Stripe is configured and user selected online card deposit, create real Stripe Checkout
  if (input.paymentChoice === 'deposit_online' && isStripeConfigured()) {
    const successUrl = `${ctx.origin}/booking/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${bookingId}`
    const cancelUrl = `${ctx.origin}/booking/cancel?booking_id=${bookingId}`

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

  // Default Live 2-Step Flow: 15-Minute Hold + Official Payment Link + Anti-Fake Telegram Shield + Full WhatsApp Export
  const holdExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
  const confirmToken = signBookingVerificationToken(bookingId, 'confirm')
  const rejectToken = signBookingVerificationToken(bookingId, 'reject')

  await sendTelegramNotification({
    type: 'booking_hold_verification',
    operatorId: 'live-pitch',
    operatorBrand: brandName,
    operatorWhatsApp: waDigits,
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
