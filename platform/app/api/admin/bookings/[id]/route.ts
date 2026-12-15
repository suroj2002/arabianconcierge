// ============================================================
// GET /api/admin/bookings/[id] - Get single booking details
// PATCH /api/admin/bookings/[id] - 1-Click Confirm & Lock / Cancel & Release
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { id } = params
    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const { data: booking, error } = await supabase
      .from('bookings')
      .select(`
        *,
        items (id, name, category, tag, specs, images, base_price_cents, currency),
        operators (brand_name, whatsapp, market, niche)
      `)
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (error || !booking) {
      return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 })
    }

    return NextResponse.json({ success: true, data: booking })
  } catch (error) {
    console.error('Admin booking get error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { id } = params
    const body = await request.json()
    const { action, reason } = body

    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, payment_status, item_id, start_date, end_date, start_time, deposit_cents')
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (!booking) {
      return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 })
    }

    if (action === 'cancel') {
      if (booking.payment_status === 'cancelled' || booking.payment_status === 'refunded') {
        return NextResponse.json({ success: false, error: 'Already cancelled' }, { status: 400 })
      }

      const { error } = await supabase.rpc('cancel_booking', {
        p_booking_id: id,
        p_reason: reason || 'Released by operator',
        p_operator_id: operator.id,
      })

      if (error) throw error
      return NextResponse.json({ success: true, message: 'Booking cancelled and slot released' })
    }

    if (action === 'confirm') {
      if (!['pending', 'awaiting_verification'].includes(booking.payment_status)) {
        return NextResponse.json({ success: false, error: 'Booking is already finalized' }, { status: 400 })
      }

      // Remove temporary 15-min hold block if present
      await supabase
        .from('availability_blocks')
        .delete()
        .eq('booking_id', id)
        .eq('reason', 'hold')

      const { error } = await supabase
        .from('bookings')
        .update({
          payment_status: 'deposit_paid',
          confirmed_by_operator: true,
          confirmed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)

      if (error) throw error

      await supabase.from('availability_blocks').insert({
        item_id: booking.item_id,
        unit_index: 0,
        start_date: booking.start_date,
        end_date: booking.end_date,
        start_time: booking.start_time,
        end_time: booking.start_time,
        reason: 'booked',
        booking_id: id,
      })

      await supabase.rpc('decrement_available_units', { p_item_id: booking.item_id })

      await supabase.from('audit_logs').insert({
        operator_id: operator.id,
        booking_id: id,
        action: 'manual_confirmation',
        new_data: { reason: 'Verified & locked by operator via dashboard' },
      })

      return NextResponse.json({ success: true, message: 'Deposit verified & slot locked' })
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Admin booking update error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
