// ============================================================
// Telegram Bot Notifications & 1-Click Payment Verification Shield
// Uses safe HTML parse_mode + links directly to CLIENT's WhatsApp!
// ============================================================
import { getCurrencyDivisor } from '@/lib/utils/price'

export interface BookingNotificationData {
  type:
    | 'booking_confirmed'
    | 'booking_hold_verification'
    | 'booking_cancelled'
    | 'payment_received'
    | 'abandoned_lead'
    | 'receipt_submitted'
  operatorId: string
  operatorBrand: string
  operatorWhatsApp: string
  operatorTelegramChatId?: string | null
  verifyUrls?: {
    confirmUrl: string
    rejectUrl: string
  }
  booking: {
    id: string
    itemName: string
    customerName: string
    customerPhone: string
    startDate: string
    startTime: string
    totalCents: number
    depositCents?: number
    currency: string
    paymentType?: 'deposit' | 'full'
    extraInfo?: string | null
    variantLabel?: string | null
    paymentReference?: string | null
    receiptFileName?: string | null
    aiChatSummary?: string | null
    /** Pre-formatted amounts (used by stateless receipt endpoint where no DB booking exists) */
    depositFormatted?: string | null
    totalFormatted?: string | null
  }
}

function formatMoney(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency)
  const major = amountCents / divisor
  return `${major.toLocaleString('en-US', { maximumFractionDigits: divisor === 1000 ? 2 : 0 })} ${currency}`
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function sendTelegramNotification(data: BookingNotificationData): Promise<boolean> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN

  // Notify BOTH the operator AND the platform owner (TELEGRAM_CHAT_ID) simultaneously.
  // Previously only one recipient was used, so the owner missed leads whenever the operator had a chat configured.
  const chatIds = Array.from(
    new Set(
      [data.operatorTelegramChatId, process.env.TELEGRAM_CHAT_ID].filter(
        (id): id is string => Boolean(id) && !String(id).includes('1234567890')
      )
    )
  )

  if (!botToken || botToken.includes('ABCdef') || chatIds.length === 0) {
    return false
  }

  const { type, operatorBrand, booking, verifyUrls } = data
  const clientDigits = booking.customerPhone.replace(/\D/g, '')
  const refCode = booking.id.slice(0, 8).toUpperCase()
  const totalText = formatMoney(booking.totalCents, booking.currency)
  const depText = formatMoney(booking.depositCents ?? Math.round(booking.totalCents * 0.2), booking.currency)

  const clientConfirmWa = `https://wa.me/${clientDigits}?text=${encodeURIComponent(
    `Hello ${booking.customerName}! Your reservation with ${operatorBrand} for ${booking.itemName} on ${booking.startDate} at ${booking.startTime} (Ref #${refCode}) is CONFIRMED.`
  )}`
  const clientFollowUpWa = `https://wa.me/${clientDigits}?text=${encodeURIComponent(
    `Hello ${booking.customerName}! This is ${operatorBrand} regarding your ${booking.itemName} request for ${booking.startDate} at ${booking.startTime}. Shall we lock this slot for you?`
  )}`

  let html = ''
  let inlineKeyboard: Array<Array<{ text: string; url: string }>> = []

  switch (type) {
    case 'booking_confirmed': {
      html = [
        `✅ <b>VERIFIED DEPOSIT PAID — SLOT LOCKED</b>`,
        ``,
        `🏢 <b>Brand:</b> ${escapeHtml(operatorBrand)}`,
        `🚘 <b>Item:</b> ${escapeHtml(booking.itemName)}${booking.variantLabel ? ` (${escapeHtml(booking.variantLabel)})` : ''}`,
        `👤 <b>Client:</b> ${escapeHtml(booking.customerName)}`,
        `📱 <b>Client Phone:</b> <code>${escapeHtml(booking.customerPhone)}</code>`,
        `📅 <b>Schedule:</b> ${escapeHtml(booking.startDate)} · ${escapeHtml(booking.startTime)}`,
        booking.extraInfo ? `📝 <b>Details:</b> ${escapeHtml(booking.extraInfo)}` : '',
        booking.paymentReference ? `🧾 <b>Payment Ref:</b> <code>${escapeHtml(booking.paymentReference)}</code>` : '',
        booking.aiChatSummary ? `🤖 <b>AI Chat History:</b>\n${escapeHtml(booking.aiChatSummary.slice(0, 900))}` : '',
        `💳 <b>Paid Now:</b> <b>${escapeHtml(depText)}</b> (Total: ${escapeHtml(totalText)})`,
        `🆔 <b>Ref:</b> <code>#${escapeHtml(refCode)}</code>`,
      ].filter(Boolean).join('\n')

      inlineKeyboard = [[{ text: '💬 Message Client on WhatsApp', url: clientConfirmWa }]]
      break
    }

    case 'booking_hold_verification': {
      html = [
        `🛡 <b>PAYMENT VERIFICATION REQUIRED (15-MIN HOLD)</b>`,
        ``,
        `👤 <b>Client:</b> ${escapeHtml(booking.customerName)} (<code>${escapeHtml(booking.customerPhone)}</code>)`,
        `🚘 <b>Item:</b> ${escapeHtml(booking.itemName)}${booking.variantLabel ? ` (${escapeHtml(booking.variantLabel)})` : ''}`,
        `📅 <b>Schedule:</b> ${escapeHtml(booking.startDate)} · ${escapeHtml(booking.startTime)}`,
        `💵 <b>Expected Deposit:</b> <b>${escapeHtml(depText)}</b>`,
        booking.paymentReference ? `🧾 <b>Client Receipt / Ref:</b> <code>${escapeHtml(booking.paymentReference)}</code>` : '',
        booking.extraInfo ? `📝 <b>Details:</b> ${escapeHtml(booking.extraInfo)}` : '',
        booking.aiChatSummary ? `🤖 <b>AI Chat Summary:</b>\n${escapeHtml(booking.aiChatSummary.slice(0, 450))}` : '',
        `🆔 <b>Ref:</b> <code>#${escapeHtml(refCode)}</code>`,
        ``,
        `⚠️ <b>ANTI-FAKE SHIELD:</b> Do NOT trust screenshots! Check your actual Bank / Ziina SMS or app for <b>${escapeHtml(depText)}</b> before locking the calendar:`,
      ].filter(Boolean).join('\n')

      if (verifyUrls) {
        inlineKeyboard.push([
          { text: '✅ Bank SMS Verified — Lock Slot', url: verifyUrls.confirmUrl },
          { text: '❌ Not Received — Release', url: verifyUrls.rejectUrl },
        ])
      }
      inlineKeyboard.push([{ text: '💬 Message Client on WhatsApp', url: clientFollowUpWa }])
      break
    }

    case 'abandoned_lead': {
      html = [
        `🔥 <b>HOT QUALIFIED LEAD (STARTED CHECKOUT)</b>`,
        ``,
        `🏢 <b>Brand:</b> ${escapeHtml(operatorBrand)}`,
        `🚘 <b>Item:</b> ${escapeHtml(booking.itemName)}`,
        `👤 <b>Client:</b> ${escapeHtml(booking.customerName)} (<code>${escapeHtml(booking.customerPhone)}</code>)`,
        booking.variantLabel ? `🚘 <b>Variant:</b> ${escapeHtml(booking.variantLabel)}` : '',
        `📅 <b>Requested:</b> ${escapeHtml(booking.startDate)} · ${escapeHtml(booking.startTime)}`,
        booking.extraInfo ? `📝 <b>Notes:</b> ${escapeHtml(booking.extraInfo)}` : '',
        booking.aiChatSummary ? `🤖 <b>AI Chat History:</b>\n${escapeHtml(booking.aiChatSummary.slice(0, 900))}` : '',
        `💰 <b>Quote:</b> ${escapeHtml(totalText)} (20% Lock: ${escapeHtml(depText)})`,
      ].filter(Boolean).join('\n')

      inlineKeyboard = [[{ text: '💬 Close Deal on Client WhatsApp', url: clientFollowUpWa }]]
      break
    }

    case 'receipt_submitted': {
      const depShown = booking.depositFormatted || depText
      const totalShown = booking.totalFormatted || totalText
      html = [
        `🧾 <b>RECEIPT SUBMITTED BY CLIENT (UNVERIFIED)</b>`,
        ``,
        `🏢 <b>Brand:</b> ${escapeHtml(operatorBrand)}`,
        `👤 <b>Client:</b> ${escapeHtml(booking.customerName)} (<code>${escapeHtml(booking.customerPhone)}</code>)`,
        `🚘 <b>Item:</b> ${escapeHtml(booking.itemName)}${booking.variantLabel ? ` (${escapeHtml(booking.variantLabel)})` : ''}`,
        `📅 <b>Schedule:</b> ${escapeHtml(booking.startDate)} · ${escapeHtml(booking.startTime)}`,
        `💵 <b>Expected Deposit:</b> <b>${escapeHtml(depShown)}</b> (Total: ${escapeHtml(totalShown)})`,
        booking.paymentReference ? `🧾 <b>Receipt / Tx Ref:</b> <code>${escapeHtml(booking.paymentReference)}</code>` : '',
        booking.receiptFileName ? `📎 <b>File:</b> ${escapeHtml(booking.receiptFileName)}` : '',
        booking.extraInfo ? `📝 <b>Details:</b> ${escapeHtml(booking.extraInfo)}` : '',
        booking.aiChatSummary ? `🤖 <b>AI Chat History:</b>\n${escapeHtml(booking.aiChatSummary.slice(0, 900))}` : '',
        `🆔 <b>Ref:</b> <code>#${escapeHtml(refCode)}</code>`,
        ``,
        `⚠️ <b>ANTI-FAKE:</b> A screenshot is NOT proof. Verify <b>${escapeHtml(depShown)}</b> actually arrived in your bank/Ziina before locking the slot.`,
      ].filter(Boolean).join('\n')

      inlineKeyboard.push([{ text: '💬 Message Client on WhatsApp', url: clientFollowUpWa }])
      break
    }

    case 'booking_cancelled': {
      html = [
        `❌ <b>BOOKING RELEASED / CANCELLED</b>`,
        ``,
        `🏢 <b>Brand:</b> ${escapeHtml(operatorBrand)}`,
        `🚘 <b>Item:</b> ${escapeHtml(booking.itemName)}`,
        `👤 <b>Client:</b> ${escapeHtml(booking.customerName)}`,
        `📅 <b>Date:</b> ${escapeHtml(booking.startDate)} · ${escapeHtml(booking.startTime)}`,
        `🆔 <b>Ref:</b> <code>#${escapeHtml(refCode)}</code>`,
      ].join('\n')
      break
    }

    default: {
      html = `💰 <b>PAYMENT UPDATE</b> — ${escapeHtml(booking.itemName)} (#${escapeHtml(refCode)})`
    }
  }

  try {
    const payload: Record<string, unknown> = {
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }
    if (inlineKeyboard.length > 0) {
      payload.reply_markup = { inline_keyboard: inlineKeyboard }
    }

    let anySuccess = false
    for (const chatId of chatIds) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, chat_id: chatId }),
        })
        if (res.ok) {
          anySuccess = true
        } else {
          const err = await res.text().catch(() => '')
          console.error(`Telegram API error (chat ${chatId}):`, err)
        }
      } catch (err) {
        console.error(`Telegram send failed (chat ${chatId}):`, err)
      }
    }
    return anySuccess
  } catch (err) {
    console.error('Telegram notification failed:', err)
    return false
  }
}
