// ============================================================
// GET  /api/admin/auth -> Check admin session & gateway connection status
// POST /api/admin/auth -> Login, Logout, or Change Password (invalidates old immediately)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import {
  clearAdminSessionCookie,
  isAdminAuthenticated,
  issueAdminSessionCookie,
  setNewAdminPassword,
  verifyAdminPassword,
} from '@/lib/admin-auth'
import { ratelimit } from '@/lib/ratelimit'
import { appendAdminAudit, getAdminAuditLog } from '@/lib/admin-audit'
import {
  confirmTotpEnrollment,
  disableTotp,
  getTotpRecord,
  startTotpEnrollment,
  verifyTotpOrRecovery,
} from '@/lib/admin-totp'
import { isStripeConfigured, isZiinaConfigured } from '@/lib/stripe/server'
import { isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { isBlobConfigured } from '@/lib/blob-kv'

export async function GET() {
  const authenticated = await isAdminAuthenticated()
  const totp = await getTotpRecord()
  return NextResponse.json({
    success: true,
    data: {
      authenticated,
      twoFactorEnabled: Boolean(totp?.enabled),
      auditLog: authenticated ? (await getAdminAuditLog()).slice(0, 30) : [],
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
    const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const body = await request.json()
    const action = body?.action as
      | 'login'
      | 'logout'
      | 'change_password'
      | 'totp_enroll_start'
      | 'totp_enroll_confirm'
      | 'totp_disable'

    if (action === 'logout') {
      clearAdminSessionCookie()
      await appendAdminAudit({ action: 'admin_logout', detail: 'Session cleared', ip })
      return NextResponse.json({ success: true })
    }

    if (action === 'login') {
      const rl = await ratelimit.limit(`admin_login:${ip}`)
      if (!rl.success) {
        return NextResponse.json(
          { success: false, error: 'Too many login attempts. Please wait before retrying.' },
          { status: 429 }
        )
      }
      const password = String(body?.password || '')
      if (!password) {
        return NextResponse.json({ success: false, error: 'Password is required' }, { status: 400 })
      }
      const check = await verifyAdminPassword(password)
      if (!check.ok) {
        await appendAdminAudit({ action: 'admin_login_failed', detail: 'Invalid password', ip })
        return NextResponse.json({ success: false, error: 'Invalid password' }, { status: 401 })
      }

      const totp = await getTotpRecord()
      if (totp?.enabled) {
        const otp = String(body?.totpCode || '').trim()
        if (!otp) {
          return NextResponse.json(
            { success: false, code: 'TOTP_REQUIRED', error: '2FA verification code required' },
            { status: 401 }
          )
        }
        const okOtp = await verifyTotpOrRecovery(otp)
        if (!okOtp) {
          await appendAdminAudit({ action: 'admin_2fa_failed', detail: 'Invalid 2FA code', ip })
          return NextResponse.json({ success: false, error: 'Invalid 2FA code' }, { status: 401 })
        }
      }

      issueAdminSessionCookie(check.version)
      await appendAdminAudit({ action: 'admin_login_success', detail: `v${check.version}`, ip })
      return NextResponse.json({ success: true })
    }

    if (action === 'totp_enroll_start') {
      const authed = await isAdminAuthenticated()
      if (!authed) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
      const enrolled = await startTotpEnrollment()
      await appendAdminAudit({ action: 'admin_2fa_enroll_start', detail: 'Enrollment started', ip })
      return NextResponse.json({ success: true, data: enrolled })
    }

    if (action === 'totp_enroll_confirm') {
      const authed = await isAdminAuthenticated()
      if (!authed) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
      const ok = await confirmTotpEnrollment(String(body?.code || ''))
      if (!ok) return NextResponse.json({ success: false, error: 'Invalid verification code' }, { status: 400 })
      await appendAdminAudit({ action: 'admin_2fa_enabled', detail: 'TOTP 2FA enabled', ip })
      return NextResponse.json({ success: true })
    }

    if (action === 'totp_disable') {
      const authed = await isAdminAuthenticated()
      if (!authed) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
      await disableTotp()
      await appendAdminAudit({ action: 'admin_2fa_disabled', detail: 'TOTP 2FA disabled', ip })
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
      await appendAdminAudit({ action: 'admin_password_changed', detail: 'Old password invalidated', ip })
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
