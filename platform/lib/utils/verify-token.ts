// ============================================================
// Signed HMAC Token Generator for 1-Click Telegram Verification
// Ensures nobody can forge a booking confirmation link without secret
// ============================================================
import crypto from 'crypto'

function getVerifySecret(): string {
  return (
    process.env.TELEGRAM_VERIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'arabian-concierge-verify-shield-v1'
  )
}

export function signBookingVerificationToken(
  bookingId: string,
  action: 'confirm' | 'reject'
): string {
  return crypto
    .createHmac('sha256', getVerifySecret())
    .update(`${bookingId}:${action}`)
    .digest('hex')
    .slice(0, 32)
}

export function verifyBookingVerificationToken(
  bookingId: string,
  action: 'confirm' | 'reject',
  token: string
): boolean {
  if (!bookingId || !token) return false
  const expected = signBookingVerificationToken(bookingId, action)
  if (expected.length !== token.length) return false
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
  } catch {
    return false
  }
}
