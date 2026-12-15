// ============================================================
// GET /api/admin/availability - Get operator's availability blocks
// POST /api/admin/availability - Create manual availability block
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { availabilityBlockSchema } from '@/lib/utils/validation'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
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

    const sp = request.nextUrl.searchParams
    const itemId = sp.get('itemId')
    const dateFrom = sp.get('dateFrom')
    const dateTo = sp.get('dateTo')

    let query = supabase
      .from('availability_blocks')
      .select(`
        *,
        items!inner (id, name, operator_id)
      `)
      .eq('items.operator_id', operator.id)
      .order('start_date', { ascending: true })

    if (itemId) query = query.eq('item_id', itemId)
    if (dateFrom) query = query.gte('end_date', dateFrom)
    if (dateTo) query = query.lte('start_date', dateTo)

    const { data, error } = await query
    if (error) throw error

    return NextResponse.json({ success: true, data: data || [] })
  } catch (error) {
    console.error('Admin availability list error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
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

    const body = await request.json()
    const validation = availabilityBlockSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid input', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const input = validation.data

    const { data: item } = await supabase
      .from('items')
      .select('id, units_total')
      .eq('id', input.itemId)
      .eq('operator_id', operator.id)
      .single()

    if (!item) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    if (input.unitIndex >= item.units_total) {
      return NextResponse.json({ success: false, error: 'Invalid unit index' }, { status: 400 })
    }

    const { data: overlapping } = await supabase
      .from('availability_blocks')
      .select('id')
      .eq('item_id', input.itemId)
      .eq('unit_index', input.unitIndex)
      .lte('start_date', input.endDate)
      .gte('end_date', input.startDate)
      .limit(1)

    if (overlapping && overlapping.length > 0) {
      return NextResponse.json({ success: false, error: 'Overlapping availability block exists' }, { status: 409 })
    }

    const { data: block, error } = await supabase
      .from('availability_blocks')
      .insert({
        item_id: input.itemId,
        unit_index: input.unitIndex,
        start_date: input.startDate,
        end_date: input.endDate,
        start_time: input.startTime,
        end_time: input.endTime,
        reason: input.reason,
        notes: input.notes,
      })
      .select()
      .single()

    if (error) throw error

    if (input.reason === 'booked' || input.reason === 'maintenance' || input.reason === 'owner_use') {
      await supabase.rpc('decrement_available_units', { p_item_id: input.itemId })
    }

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      item_id: input.itemId,
      action: 'availability_blocked',
      new_data: input,
    })

    return NextResponse.json({ success: true, data: block })
  } catch (error) {
    console.error('Admin availability create error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
