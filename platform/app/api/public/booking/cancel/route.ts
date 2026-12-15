// ============================================================
// GET /api/public/booking/cancel - Handle checkout cancellation
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const bookingId = request.nextUrl.searchParams.get('booking_id')
    if (!bookingId) {
      return NextResponse.json({ success: false, error: 'Missing booking_id' }, { status: 400 })
    }

    if (isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: booking } = await supabase
        .from('bookings')
        .select('id, payment_status')
        .eq('id', bookingId)
        .single()

      if (booking) {
        return NextResponse.json({
          success: true,
          data: {
            bookingId: booking.id,
            status: booking.payment_status,
            message: 'Checkout cancelled. No charge was made.',
          },
        })
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        bookingId,
        status: 'cancelled',
        message: 'Checkout cancelled. No charge was made.',
      },
    })
  } catch (error) {
    console.error('Booking cancel error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
