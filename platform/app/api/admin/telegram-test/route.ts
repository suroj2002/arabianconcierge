// ============================================================
// POST /api/admin/telegram-test
// Sends a real diagnostic test message to Telegram and returns
// the EXACT Telegram Bot API error (if token/chat_id is missing or invalid).
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { getRuntimeSettings } from '@/lib/runtime-settings'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const settings = await getRuntimeSettings()
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(body?.chatId || settings.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || '').trim()

  if (!botToken || botToken.includes('ABCdef')) {
    return NextResponse.json(
      {
        success: false,
        code: 'MISSING_BOT_TOKEN',
        error:
          'TELEGRAM_BOT_TOKEN is not set in Vercel Environment Variables yet. Create a bot via @BotFather, add TELEGRAM_BOT_TOKEN in Vercel, and redeploy.',
      },
      { status: 400 }
    )
  }

  if (!chatId || chatId.includes('1234567890')) {
    return NextResponse.json(
      {
        success: false,
        code: 'MISSING_CHAT_ID',
        error:
          'Telegram Chat ID is empty. Open @userinfobot, copy your numeric ID, paste it here, and press /start on your bot first.',
      },
      { status: 400 }
    )
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        parse_mode: 'HTML',
        text: [
          '✅ <b>Arabian Concierge — Telegram Test Successful!</b>',
          '',
          `🏢 <b>Brand:</b> ${settings.brand_name}`,
          `🆔 <b>Chat ID:</b> <code>${chatId}</code>`,
          '🛡 Payment holds, receipts & AI chat summaries will arrive here.',
        ].join('\n'),
      }),
    })

    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.ok) {
      return NextResponse.json(
        {
          success: false,
          code: 'TELEGRAM_API_ERROR',
          error:
            data?.description ||
            `Telegram returned HTTP ${res.status}. Make sure you opened your bot and pressed /start!`,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      data: { message: 'Test message delivered to your Telegram!' },
    })
  } catch (err) {
    console.error('Telegram test failed:', err)
    return NextResponse.json(
      { success: false, error: 'Network error reaching api.telegram.org' },
      { status: 500 }
    )
  }
}
