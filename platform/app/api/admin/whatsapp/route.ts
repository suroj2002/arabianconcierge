// ============================================================
// GET / POST /api/admin/whatsapp
// Manage WhatsApp Cloud API settings, AI enable/disable, human handoff resume,
// and conversation history from Master Admin.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  getWhatsAppState,
  isWhatsAppCloudConfigured,
  saveWhatsAppState,
} from '@/lib/whatsapp/server'
import { appendAdminAudit } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const state = await getWhatsAppState()
  return NextResponse.json({
    success: true,
    data: {
      configured: isWhatsAppCloudConfigured(),
      status: isWhatsAppCloudConfigured() ? 'connected' : 'pending_configuration',
      ai_enabled: state.ai_enabled,
      daily_message_limit: state.daily_message_limit,
      daily_messages_sent: state.daily_messages_sent,
      conversations: Object.values(state.conversations).sort((a, b) =>
        b.updated_at.localeCompare(a.updated_at)
      ),
    },
  })
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const state = await getWhatsAppState()

  if (typeof body?.ai_enabled === 'boolean') {
    state.ai_enabled = body.ai_enabled
    await appendAdminAudit({
      action: 'whatsapp_ai_toggle',
      detail: `ai_enabled=${body.ai_enabled}`,
    })
  }
  if (Number.isFinite(Number(body?.daily_message_limit))) {
    state.daily_message_limit = Math.max(10, Math.min(10000, Number(body.daily_message_limit)))
  }
  if (body?.resume_phone) {
    const key = String(body.resume_phone).replace(/\D/g, '')
    if (state.conversations[key]) {
      state.conversations[key].ai_paused = false
      state.conversations[key].handoff_reason = null
      await appendAdminAudit({ action: 'whatsapp_resume_ai', detail: `phone=***${key.slice(-4)}` })
    }
  }

  await saveWhatsAppState(state)
  return NextResponse.json({ success: true, data: { ai_enabled: state.ai_enabled } })
}
