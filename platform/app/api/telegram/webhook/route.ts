// ============================================================
// POST /api/telegram/webhook
// Official Telegram Stars (XTR) Payment & Bot Webhook for @Dubayagentbot
// Flow:
//   1. /start stars_<REF>_<STARS> -> sends REAL Telegram Stars invoice (currency: 'XTR')
//   2. pre_checkout_query         -> validates invoice & approves checkout
//   3. successful_payment         -> fires ONLY after real payment clears;
//                                    confirms to client AND alerts owner chat!
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'

async function tgCall(method: string, body: Record<string, unknown>) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim()
  if (!token) return null
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json().catch(() => null)
}

export async function POST(request: NextRequest) {
  const secretEnv = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()
  if (secretEnv) {
    const incomingSecret = headers().get('x-telegram-bot-api-secret-token') || ''
    if (incomingSecret !== secretEnv) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const update = await request.json().catch(() => null)
    if (!update) return NextResponse.json({ ok: true })

    // 1. Approve pre-checkout query (must reply within 10 seconds!)
    if (update.pre_checkout_query) {
      const pcq = update.pre_checkout_query
      const payload = String(pcq.invoice_payload || '')
      const valid = payload.startsWith('stars:') && pcq.currency === 'XTR' && Number(pcq.total_amount) > 0
      await tgCall('answerPreCheckoutQuery', {
        pre_checkout_query_id: pcq.id,
        ok: valid,
        ...(valid ? {} : { error_message: 'Invalid reservation invoice. Please start booking again on arabianconcierge.com.' }),
      })
      return NextResponse.json({ ok: true })
    }

    const msg = update.message
    if (!msg) return NextResponse.json({ ok: true })
    const chatId = msg.chat?.id
    if (!chatId) return NextResponse.json({ ok: true })

    // 2. Real payment confirmed by Telegram servers (ONLY fires when paid!)
    if (msg.successful_payment) {
      const sp = msg.successful_payment
      const payload = String(sp.invoice_payload || '')
      const parts = payload.split(':')
      const refCode = parts[1] || 'VIP'
      const starsPaid = Number(sp.total_amount || 0)
      const chargeId = String(sp.telegram_payment_charge_id || '')
      const payerName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Guest'
      const payerUser = msg.from?.username ? `@${msg.from.username}` : `ID:${msg.from?.id || chatId}`

      // Confirm to paying client
      await tgCall('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: [
          '✅ <b>Payment Verified — Deposit Received!</b>',
          '',
          `🆔 <b>Booking Ref:</b> <code>#${refCode}</code>`,
          `⭐ <b>Paid:</b> <b>${starsPaid.toLocaleString('en-US')} Stars</b>`,
          `🧾 <b>Telegram Charge ID:</b> <code>${chargeId}</code>`,
          '',
          'Our VIP concierge desk has been notified and will confirm your exact pickup/departure details shortly.',
        ].join('\n'),
      })

      // Notify owner / operator desk with verified charge ID
      const ownerChatId = (process.env.TELEGRAM_CHAT_ID || '').trim()
      if (ownerChatId && String(ownerChatId) !== String(chatId)) {
        await tgCall('sendMessage', {
          chat_id: ownerChatId,
          parse_mode: 'HTML',
          text: [
            '💰 <b>REAL TELEGRAM STARS PAYMENT VERIFIED!</b>',
            '',
            `🆔 <b>Ref:</b> <code>#${refCode}</code>`,
            `⭐ <b>Amount Paid:</b> <b>${starsPaid.toLocaleString('en-US')} XTR (Stars)</b>`,
            `👤 <b>Client:</b> ${payerName} (${payerUser})`,
            `🧾 <b>Charge ID:</b> <code>${chargeId}</code>`,
            '',
            '✅ Safe to lock the calendar slot — verified directly by Telegram servers.',
          ].join('\n'),
        })
      }
      return NextResponse.json({ ok: true })
    }

    // 3. Handle /start commands (including Stars deep-link: /start stars_<REF>_<AMOUNT>)
    const text = String(msg.text || '').trim()
    const starsMatch = text.match(/^\/start\s+stars_([A-Za-z0-9]+)_(\d+)/)
    if (starsMatch) {
      const refCode = starsMatch[1].toUpperCase()
      const starsAmount = Math.max(1, Math.min(1000000, Number(starsMatch[2])))

      await tgCall('sendInvoice', {
        chat_id: chatId,
        title: `20% VIP Deposit Lock (#${refCode})`,
        description: `Arabian Concierge reservation deposit for booking reference #${refCode}. Instant verified confirmation upon payment.`,
        payload: `stars:${refCode}:${starsAmount}:${chatId}`,
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: `20% Deposit (#${refCode})`, amount: starsAmount }],
      })
      return NextResponse.json({ ok: true })
    }

    if (text.startsWith('/start')) {
      await tgCall('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: [
          '✨ <b>Welcome to Arabian Concierge (@Dubayagentbot)</b>',
          '',
          'Reserve private yachts, VIP chauffeurs, exotic supercars, and luxury villas across Dubai, Riyadh, Jeddah, Doha, and Muscat.',
          '',
          '🌐 <b>Open live catalog:</b> https://arabianconcierge.com',
          '⭐ <i>Select “Telegram Stars” during checkout to receive your instant verified payment invoice right here.</i>',
        ].join('\n'),
      })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Telegram webhook error:', err)
    return NextResponse.json({ ok: true })
  }
}
