// ============================================================
// GET /api/admin/bookings
// List bookings for authenticated operator
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient()
    
    // Get authenticated user
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    // Verify user is an operator
    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) {
      return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })
    }

    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const pageSize = Math.min(parseInt(searchParams.get('pageSize') || '20'), 100)
    const status = searchParams.get('status')
    const itemId = searchParams.get('itemId')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')

    let query = supabase
      .from('bookings')
      .select(`
        *,
        items (name, category, images)
      `, { count: 'exact' })
      .eq('operator_id', operator.id)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1)

    if (status) query = query.eq('payment_status', status)
    if (itemId) query = query.eq('item_id', itemId)
    if (dateFrom) query = query.gte('start_date', dateFrom)
    if (dateTo) query = query.lte('start_date', dateTo)

    const { data, error, count } = await query

    if (error) throw error

    return NextResponse.json({
      success: true,
      data: data || [],
      pagination: {
        page,
        pageSize,
        totalCount: count || 0,
        totalPages: Math.ceil((count || 0) / pageSize),
      },
    })

  } catch (error) {
    console.error('Admin bookings list error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
