// ============================================================
// GET /api/admin/settings  -> Read saved wallet, link & Telegram settings
// POST /api/admin/settings -> Save wallet, link & Telegram settings server-side
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { getRuntimeSettings, saveRuntimeSettings } from '@/lib/runtime-settings'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  const settings = await getRuntimeSettings()
  // Never pre-fill the owner's server env TELEGRAM_CHAT_ID or placeholder WhatsApp into public demo inputs
  const envChatId = (process.env.TELEGRAM_CHAT_ID || '').trim()
  const safeSettings = {
    ...settings,
    whatsapp: settings.whatsapp === '+971500000000' ? '' : settings.whatsapp,
    telegram_chat_id:
      envChatId && settings.telegram_chat_id === envChatId ? '' : settings.telegram_chat_id,
  }
  return NextResponse.json({ success: true, data: safeSettings })
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await request.json()
    const { settings, persistedGlobally } = await saveRuntimeSettings({
      brand_name: body?.brand_name,
      market: body?.market,
      niche: body?.niche,
      whatsapp: body?.whatsapp,
      telegram_chat_id: body?.telegram_chat_id,
      telegram_bot_username: body?.telegram_bot_username,
      payment_mode: body?.payment_mode,
      payment_link_url: body?.payment_link_url,
      usdt_trc20_wallet: body?.usdt_trc20_wallet,
      usdt_bep20_wallet: body?.usdt_bep20_wallet,
    })
    return NextResponse.json({
      success: true,
      data: settings,
      persistedGlobally,
    })
  } catch (err) {
    console.error('Save runtime settings error:', err)
    return NextResponse.json({ success: false, error: 'Failed to save settings' }, { status: 500 })
  }
}
