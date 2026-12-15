// ============================================================
// GET /api/admin/stats - Get operator dashboard statistics
// ============================================================
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    // Get stats using RPC
    const { data: stats, error } = await supabase.rpc('get_operator_stats', {
      p_operator_id: operator.id,
    })

    if (error) throw error

    // Also get recent bookings
    const { data: recentBookings } = await supabase
      .from('bookings')
      .select(`
        id, customer_name, start_date, start_time, total_cents, currency, payment_status, created_at,
        items (name)
      `)
      .eq('operator_id', operator.id)
      .order('created_at', { ascending: false })
      .limit(5)

    return NextResponse.json({
      success: true,
      data: {
        ...stats,
        recentBookings: recentBookings || [],
      },
    })

  } catch (error) {
    console.error('Admin stats error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
