// ============================================================
// GET /api/public/markets - Get all GCC markets (DB or fallback)
// ============================================================
import { NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { MARKETS_CONFIG } from '@/lib/catalog-fallback'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    if (isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: markets, error } = await supabase.from('markets').select('*').order('id')
      if (!error && markets && markets.length > 0) {
        return NextResponse.json({ success: true, data: markets })
      }
    }

    return NextResponse.json({
      success: true,
      data: Object.values(MARKETS_CONFIG),
    })
  } catch (error) {
    console.error('Public markets error:', error)
    return NextResponse.json({ success: true, data: Object.values(MARKETS_CONFIG) })
  }
}
