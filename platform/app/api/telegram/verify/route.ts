// ============================================================
// GET /api/telegram/verify
// 1-Click HMAC-Verified Operator Approval / Rejection from Telegram
// Protects operators against fake payment screenshots!
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { verifyBookingVerificationToken } from '@/lib/utils/verify-token'
import { updateBookingInAdminBlob } from '@/lib/admin-state-store'

function renderHtmlCard(params: {
  title: string
  subtitle: string
  accent: string
  clientWaUrl?: string | null
}) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${params.title}</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#07080a; color:#f5f2eb; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; padding:20px; }
    .card { max-width:440px; width:100%; background:#111318; border:1px solid rgba(201,169,110,.35); border-radius:18px; padding:28px 24px; text-align:center; box-shadow:0 24px 60px rgba(0,0,0,.55); }
    .badge { display:inline-block; padding:6px 14px; border-radius:999px; font-size:12px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; background:rgba(201,169,110,.12); color:${params.accent}; margin-bottom:16px; }
    h1 { font-size:22px; margin:0 0 10px; line-height:1.3; }
    p { font-size:14px; line-height:1.6; color:#b8b4aa; margin:0 0 22px; }
    a.btn { display:block; text-decoration:none; padding:14px 18px; border-radius:999px; font-weight:600; font-size:14px; background:#25D366; color:#051b0d; margin-bottom:10px; }
    a.sec { display:block; text-decoration:none; padding:12px 18px; border-radius:999px; font-size:13px; color:#c9a96e; border:1px solid rgba(201,169,110,.3); }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Arabian Concierge · Payment Shield</div>
    <h1>${params.title}</h1>
    <p>${params.subtitle}</p>
    ${params.clientWaUrl ? `<a class="btn" href="${params.clientWaUrl}">💬 Send 1-Tap Confirmation to Client on WhatsApp</a>` : ''}
    <a class="sec" href="/admin">Open Operator Dashboard</a>
  </div>
</body>
</html>`
  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const bookingId = sp.get('booking_id') || ''
  const action = sp.get('action') as 'confirm' | 'reject' | null
  const token = sp.get('token') || ''

  if (!bookingId || (action !== 'confirm' && action !== 'reject') || !token) {
    return renderHtmlCard({
      title: 'Invalid Verification Link',
      subtitle: 'Missing booking reference or security signature.',
      accent: '#ef4444',
    })
  }

  if (!verifyBookingVerificationToken(bookingId, action, token)) {
    return renderHtmlCard({
      title: 'Security Signature Mismatch',
      subtitle: 'This verification link is invalid or expired.',
      accent: '#ef4444',
    })
  }

  const refCode = bookingId.slice(0, 8).toUpperCase()

  if (isServiceSupabaseConfigured()) {
    const supabase = createServiceClient()
    const { data: booking } = await supabase
      .from('bookings')
      .select(`
        *,
        items (id, name),
        operators (id, brand_name)
      `)
      .eq('id', bookingId)
      .single()

    if (booking) {
      const itemName = (booking.items as any)?.name || 'VIP Reservation'
      const brandName = (booking.operators as any)?.brand_name || 'Concierge Desk'
      const clientDigits = String(booking.customer_phone || '').replace(/\D/g, '')

      if (action === 'confirm') {
        // Delete temporary hold block first so atomic confirm_booking_payment inserts permanent 'booked' block cleanly
        await supabase
          .from('availability_blocks')
          .delete()
          .eq('booking_id', bookingId)
          .eq('reason', 'hold')

        if (booking.payment_status !== 'deposit_paid' && booking.payment_status !== 'full_paid') {
          await supabase.rpc('confirm_booking_payment', {
            p_booking_id: bookingId,
            p_payment_intent_id: `tg_verified_${Date.now()}`,
            p_amount_cents: booking.deposit_cents,
            p_payment_type: 'deposit',
          })
          await supabase
            .from('bookings')
            .update({ confirmed_by_operator: true, confirmed_at: new Date().toISOString() })
            .eq('id', bookingId)
        }

        const clientWaUrl = clientDigits
          ? `https://wa.me/${clientDigits}?text=${encodeURIComponent(
              `Hello ${booking.customer_name}! We verified your deposit and LOCKED your reservation (#${refCode}) with ${brandName} for ${itemName} on ${booking.start_date} at ${booking.start_time}. We look forward to welcoming you!`
            )}`
          : null

        return renderHtmlCard({
          title: `✅ Slot Locked (#${refCode})`,
          subtitle: `${itemName} on ${booking.start_date} at ${booking.start_time} is now officially locked for ${booking.customer_name}.`,
          accent: '#34d399',
          clientWaUrl,
        })
      }

      // Reject / Release hold
      await supabase
        .from('availability_blocks')
        .delete()
        .eq('booking_id', bookingId)

      await supabase
        .from('bookings')
        .update({
          payment_status: 'cancelled',
          cancel_reason: 'Deposit not received in bank/Ziina — released via Telegram Shield',
          cancelled_at: new Date().toISOString(),
        })
        .eq('id', bookingId)

      return renderHtmlCard({
        title: `❌ Hold Released (#${refCode})`,
        subtitle: `The 15-minute hold for ${itemName} has been cancelled and the slot is immediately open for real paying clients.`,
        accent: '#f87171',
      })
    }
  }

  // Fallback / Blob-synced mode: update booking status in /admin private Blob immediately!
  await updateBookingInAdminBlob(bookingId, {
    payment_status: action === 'confirm' ? 'deposit_paid' : 'cancelled',
  })

  if (action === 'confirm') {
    const clientDigits = (sp.get('phone') || '').replace(/\D/g, '')
    const clientName = sp.get('name') || 'VIP Guest'
    const itemName = sp.get('item') || 'VIP Selection'
    const brandName = sp.get('brand') || 'VIP Concierge'
    const clientWaUrl = clientDigits
      ? `https://wa.me/${clientDigits}?text=${encodeURIComponent(
          `Hello ${clientName}! Your deposit is verified and your reservation (#${refCode}) with ${brandName} for ${itemName} is officially LOCKED.`
        )}`
      : null

    return renderHtmlCard({
      title: `✅ Deposit Verified — Slot Locked (#${refCode})`,
      subtitle: `${itemName} is now locked for ${clientName}. Tap below to send their instant WhatsApp voucher.`,
      accent: '#34d399',
      clientWaUrl,
    })
  }

  return renderHtmlCard({
    title: `❌ Hold Released (#${refCode})`,
    subtitle: 'Unpaid hold removed. Your calendar slot is open again.',
    accent: '#f87171',
  })
}
