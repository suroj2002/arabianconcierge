// ============================================================
// GET  /api/admin/auth -> Check admin session & gateway connection status
// POST /api/admin/auth -> Login, Logout, or Change Password (invalidates old immediately)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import {
  clearAdminSessionCookie,
  isAdminAuthenticated,
  issueAdminSessionCookie,
  setNewAdminPassword,
  verifyAdminPassword,
} from '@/lib/admin-auth'
import { isStripeConfigured, isZiinaConfigured } from '@/lib/stripe/server'
import { isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { isBlobConfigured } from '@/lib/blob-kv'

export async function GET() {
  const authenticated = await isAdminAuthenticated()
  return NextResponse.json({
    success: true,
    data: {
      authenticated,
      gateways: {
        stripe: isStripeConfigured(),
        ziina: isZiinaConfigured(),
        supabase: isServiceSupabaseConfigured(),
        telegramBot: Boolean(process.env.TELEGRAM_BOT_TOKEN && !process.env.TELEGRAM_BOT_TOKEN.includes('ABCdef')),
        usdtEnv: Boolean(process.env.NEXT_PUBLIC_USDT_WALLET),
        cloudSync: isBlobConfigured(),
      },
    },
  })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const action = body?.action as 'login' | 'logout' | 'change_password'

    if (action === 'logout') {
      clearAdminSessionCookie()
      return NextResponse.json({ success: true })
    }

    if (action === 'login') {
      const password = String(body?.password || '')
      if (!password) {
        return NextResponse.json({ success: false, error: 'Password is required' }, { status: 400 })
      }
      const check = await verifyAdminPassword(password)
      if (!check.ok) {
        return NextResponse.json({ success: false, error: 'Invalid password' }, { status: 401 })
      }
      issueAdminSessionCookie(check.version)
      return NextResponse.json({ success: true })
    }

    if (action === 'change_password') {
      const authed = await isAdminAuthenticated()
      if (!authed) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
      }

      const currentPassword = String(body?.currentPassword || '')
      const newPassword = String(body?.newPassword || '')

      if (newPassword.length < 6) {
        return NextResponse.json(
          { success: false, error: 'New password must be at least 6 characters' },
          { status: 400 }
        )
      }

      const check = await verifyAdminPassword(currentPassword)
      if (!check.ok) {
        return NextResponse.json(
          { success: false, error: 'Current password is incorrect' },
          { status: 401 }
        )
      }

      const { persistedGlobally } = await setNewAdminPassword(newPassword)
      return NextResponse.json({
        success: true,
        data: {
          persistedGlobally,
          message: 'Password updated. Old password is now permanently invalidated.',
        },
      })
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 })
  } catch (err) {
    console.error('Admin auth error:', err)
    return NextResponse.json({ success: false, error: 'Authentication error' }, { status: 500 })
  }
}
