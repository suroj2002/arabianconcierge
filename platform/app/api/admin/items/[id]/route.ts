// ============================================================
// GET /api/admin/items/[id] - Get single item
// PATCH /api/admin/items/[id] - Update item (status, price, specs)
// DELETE /api/admin/items/[id] - Archive item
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

    const { data: item, error } = await supabase
      .from('items')
      .select('*')
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (error || !item) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    const { data: blocks } = await supabase
      .from('availability_blocks')
      .select('*')
      .eq('item_id', id)
      .order('start_date')

    return NextResponse.json({ success: true, data: { ...item, availability_blocks: blocks || [] } })
  } catch (error) {
    console.error('Admin item get error:', error)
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
    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const { data: existingItem } = await supabase
      .from('items')
      .select('id, units_total')
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (!existingItem) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    const body = await request.json()
    const allowedFields = [
      'name', 'category', 'tag', 'specs', 'amenities', 'images',
      'model_3d_url', 'sketchfab_id', 'base_price_cents', 'currency',
      'vat_rate', 'units_total', 'units_available', 'sort_order',
      'notes', 'status', 'is_featured', 'next_free_time',
    ]

    const updateData: Record<string, any> = {}
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field]
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ success: false, error: 'No valid fields to update' }, { status: 400 })
    }

    if (updateData.status === 'booked' && updateData.units_available === undefined) {
      updateData.units_available = 0
    } else if (updateData.status === 'available' && updateData.units_available === undefined) {
      updateData.units_available = Math.max(1, existingItem.units_total || 1)
    } else if (updateData.units_available !== undefined && updateData.status === undefined) {
      updateData.status = updateData.units_available > 0 ? 'available' : 'booked'
    }

    updateData.updated_at = new Date().toISOString()

    const { data: item, error } = await supabase
      .from('items')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      item_id: id,
      action: 'item_updated',
      old_data: existingItem,
      new_data: item,
    })

    return NextResponse.json({ success: true, data: item })
  } catch (error) {
    console.error('Admin item update error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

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

    const { data: existingItem } = await supabase
      .from('items')
      .select('id, name')
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (!existingItem) {
      return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 })
    }

    const { error } = await supabase
      .from('items')
      .update({ status: 'inactive', updated_at: new Date().toISOString() })
      .eq('id', id)

    if (error) throw error

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      item_id: id,
      action: 'item_deleted',
      old_data: existingItem,
    })

    return NextResponse.json({ success: true, message: 'Item archived' })
  } catch (error) {
    console.error('Admin item delete error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
