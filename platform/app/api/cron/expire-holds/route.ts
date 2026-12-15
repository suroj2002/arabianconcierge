// ============================================================
// GET /api/cron/expire-holds — Vercel Cron (hourly, see platform/vercel.json)
// Releases 15-min payment-link holds and 30-min online-checkout holds whose
// deposit never arrived: booking -> cancelled, hold blocks deleted, slot freed.
// Bookings with hold_expires_at = null (sandbox/manual) are never touched.
// Auth: Authorization: Bearer $CRON_SECRET (Vercel sends it automatically).
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET || ''
  if (!cronSecret) {
    return NextResponse.json({ success: false, error: 'CRON_SECRET is not configured' }, { status: 503 })
  }

  const authHeader = request.headers.get('authorization') || ''
  const headerSecret = request.headers.get('x-cron-secret') || ''
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : headerSecret
  if (provided !== cronSecret) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  if (!isServiceSupabaseConfigured()) {
    return NextResponse.json({ success: true, skipped: true, reason: 'no-db (demo mode)' })
  }

  const supabase = createServiceClient()
  const nowIso = new Date().toISOString()

  // 1) Expire unpaid bookings whose hold window has passed.
  const { data: expired, error: queryError } = await supabase
    .from('bookings')
    .select('id, operator_id, payment_method')
    .in('payment_status', ['pending', 'awaiting_verification'])
    .not('hold_expires_at', 'is', null)
    .lt('hold_expires_at', nowIso)
    .limit(200)

  if (queryError) {
    console.error('expire-holds query error:', queryError)
    return NextResponse.json({ success: false, error: 'Query failed' }, { status: 500 })
  }

  let released = 0
  for (const booking of expired ?? []) {
    await supabase.from('availability_blocks').delete().eq('booking_id', booking.id)
    const { error } = await supabase.rpc('cancel_booking', {
      p_booking_id: booking.id,
      p_reason: 'Deposit hold expired (no payment received)',
      p_operator_id: booking.operator_id,
    })
    if (!error) {
      released += 1
    } else {
      // Fallback if the RPC is unavailable in an older schema deployment:
      await supabase
        .from('bookings')
        .update({ payment_status: 'cancelled', cancelled_at: nowIso, cancel_reason: 'Deposit hold expired (no payment received)', updated_at: nowIso })
        .eq('id', booking.id)
      released += 1
    }
  }

  // 2) Clean orphaned expired hold blocks (booking already handled above or deleted).
  const { count: cleanedBlocks } = await supabase
    .from('availability_blocks')
    .delete({ count: 'exact' })
    .eq('reason', 'hold')
    .lt('expires_at', nowIso)

  return NextResponse.json({ success: true, releasedBookings: released, cleanedHoldBlocks: cleanedBlocks ?? 0 })
}
