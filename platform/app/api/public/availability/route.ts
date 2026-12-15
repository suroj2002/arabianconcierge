// ============================================================
// POST /api/public/availability - Check availability for dates
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import { z } from 'zod'

const availabilityCheckSchema = z.object({
  itemId: z.string().min(1).max(100),
  niche: z.string().optional(),
  market: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  unitIndex: z.number().int().nonnegative().default(0),
})

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const validation = availabilityCheckSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid input', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { itemId, niche, market, startDate, endDate, unitIndex } = validation.data

    if (isServiceSupabaseConfigured() && UUID_RE.test(itemId)) {
      const supabase = createServiceClient()
      const { data: available, error } = await supabase.rpc('check_availability', {
        p_item_id: itemId,
        p_start_date: startDate,
        p_end_date: endDate,
        p_unit_index: unitIndex,
      })

      if (error) throw error

      const { data: availableUnits } = await supabase.rpc('get_available_units', {
        p_item_id: itemId,
        p_date: startDate,
      })

      const nowIso = new Date().toISOString()
      const { data: conflicts } = await supabase
        .from('availability_blocks')
        .select('start_date, end_date, reason, expires_at')
        .eq('item_id', itemId)
        .eq('unit_index', unitIndex)
        .lte('start_date', endDate)
        .gte('end_date', startDate)
        .in('reason', ['booked', 'hold', 'maintenance', 'owner_use'])

      const activeConflicts = (conflicts || []).filter(
        (b: any) => b.reason !== 'hold' || (b.expires_at && b.expires_at > nowIso)
      )

      return NextResponse.json({
        success: true,
        data: {
          available: Boolean(available),
          availableUnits: availableUnits ?? 0,
          conflictingBlocks: activeConflicts,
        },
      })
    }

    // Fallback catalog check
    const fb = getFallbackCatalog(niche, market)
    const found = fb.items.find((i) => i.id === itemId)
    const isAvail = found ? found.status === 'available' : true
    return NextResponse.json({
      success: true,
      data: {
        available: isAvail,
        availableUnits: isAvail ? found?.unitsAvailable ?? 1 : 0,
        conflictingBlocks: [],
      },
    })
  } catch (error) {
    console.error('Public availability check error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
