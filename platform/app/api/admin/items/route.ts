// ============================================================
// GET /api/admin/items - List operator's items
// POST /api/admin/items - Create new item
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { itemCreateSchema } from '@/lib/utils/validation'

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

    const { data: items, error } = await supabase
      .from('items')
      .select('*')
      .eq('operator_id', operator.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ success: true, data: items || [] })

  } catch (error) {
    console.error('Admin items list error:', error)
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
      .select('id, niche')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const body = await request.json()
    
    // Validate
    const validation = itemCreateSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid input', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const input = validation.data

    // Get max sort_order
    const { data: maxSort } = await supabase
      .from('items')
      .select('sort_order')
      .eq('operator_id', operator.id)
      .order('sort_order', { ascending: false })
      .limit(1)
      .single()

    const sortOrder = (maxSort?.sort_order ?? -1) + 1

    // Create item
    const { data: item, error } = await supabase
      .from('items')
      .insert({
        operator_id: operator.id,
        name: input.name,
        category: input.category,
        tag: input.tag,
        specs: input.specs,
        amenities: input.amenities,
        images: input.images || {},
        model_3d_url: input.model3dUrl,
        sketchfab_id: input.sketchfabId,
        base_price_cents: input.basePriceCents,
        currency: input.currency,
        vat_rate: input.vatRate,
        units_total: input.unitsTotal,
        units_available: input.unitsAvailable,
        sort_order: sortOrder,
        notes: input.notes,
        status: input.unitsAvailable > 0 ? 'available' : 'booked',
      })
      .select()
      .single()

    if (error) throw error

    // Audit log
    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      item_id: item.id,
      action: 'item_created',
      new_data: { name: item.name, category: item.category, base_price_cents: item.base_price_cents },
    })

    return NextResponse.json({ success: true, data: item })

  } catch (error) {
    console.error('Admin item create error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
