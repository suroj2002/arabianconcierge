// ============================================================
// GET /api/public/niches - Get all 4 luxury niches (DB or fallback)
// ============================================================
import { NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { NICHES_CONFIG } from '@/lib/catalog-fallback'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    if (isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: niches, error } = await supabase.from('niches').select('*').order('id')
      if (!error && niches && niches.length > 0) {
        return NextResponse.json({ success: true, data: niches })
      }
    }

    return NextResponse.json({
      success: true,
      data: Object.values(NICHES_CONFIG),
    })
  } catch (error) {
    console.error('Public niches error:', error)
    return NextResponse.json({ success: true, data: Object.values(NICHES_CONFIG) })
  }
}
