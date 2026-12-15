// ============================================================
// DELETE /api/admin/availability/[id] - Delete availability block
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function DELETE(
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

    const { data: block } = await supabase
      .from('availability_blocks')
      .select(`
        *,
        items!inner (id, operator_id, units_available)
      `)
      .eq('id', id)
      .eq('items.operator_id', operator.id)
      .single()

    if (!block) {
      return NextResponse.json({ success: false, error: 'Block not found' }, { status: 404 })
    }

    if (block.booking_id) {
      return NextResponse.json(
        { success: false, error: 'Cannot delete booking-related block. Cancel the booking instead.' },
        { status: 400 }
      )
    }

    const { error } = await supabase
      .from('availability_blocks')
      .delete()
      .eq('id', id)

    if (error) throw error

    if (['booked', 'maintenance', 'owner_use'].includes(block.reason)) {
      await supabase.rpc('increment_available_units', { p_item_id: block.item_id })
    }

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      item_id: block.item_id,
      action: 'availability_unblocked',
      old_data: block,
    })

    return NextResponse.json({ success: true, message: 'Availability block removed' })
  } catch (error) {
    console.error('Admin availability delete error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
