// ============================================================
// GET /api/public/operator/[brandSlug]/items
// Get operator's catalog items for public display (Next.js 14 params + fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/utils/price'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import type { Lang } from '@/lib/types/database'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: { brandSlug: string } }
) {
  try {
    const { brandSlug } = params
    const sp = request.nextUrl.searchParams
    const lang = ((sp.get('lang') as Lang) || 'en')
    const category = sp.get('category')

    if (isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: operator } = await supabase
        .from('operators')
        .select('id, brand_name, market, niche, default_lang, theme, whatsapp, payment_mode, payment_link_url')
        .eq('brand_slug', brandSlug)
        .eq('is_active', true)
        .single()

      if (operator) {
        const [{ data: marketData }, { data: nicheData }] = await Promise.all([
          supabase.from('markets').select('*').eq('id', operator.market).single(),
          supabase.from('niches').select('*').eq('id', operator.niche).single(),
        ])

        let query = supabase
          .from('items')
          .select('*')
          .eq('operator_id', operator.id)
          .in('status', ['available', 'booked'])
          .order('sort_order')

        if (category && category !== 'all') {
          query = query.eq('category', category)
        }

        const { data: items, error } = await query
        if (error) throw error

        const formattedItems = (items || []).map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          tag: item.tag?.[lang] || item.tag?.en || '',
          specs: item.specs?.[lang] || item.specs?.en || '',
          amenities: item.amenities?.[lang] || item.amenities?.en || [],
          images: item.images || {},
          model_3d_url: item.model_3d_url,
          sketchfab_id: item.sketchfab_id,
          base_price_cents: item.base_price_cents,
          currency: item.currency,
          vat_rate: item.vat_rate,
          status: item.status,
          units_left: item.units_available,
          return_date: item.return_date,
          return_time: item.return_time,
          next_free_time: item.next_free_time,
          note: item.notes?.[lang] || item.notes?.en || '',
          formatted_price: formatPrice(item.base_price_cents, item.currency, lang),
        }))

        return NextResponse.json({
          success: true,
          data: {
            operator,
            market: marketData,
            niche: nicheData,
            items: formattedItems,
          },
        })
      }
    }

    // Graceful fallback catalog for instant preview slugs
    const fallback = getFallbackCatalog(sp.get('niche'), sp.get('market'))
    return NextResponse.json({
      success: true,
      data: {
        operator: {
          id: 'fallback',
          brand_name: brandSlug.replace(/-/g, ' ').toUpperCase(),
          market: fallback.market.id,
          niche: fallback.niche.id,
          default_lang: lang,
          theme: 'light',
          whatsapp: fallback.market.defaultWhatsApp,
          payment_mode: 'sandbox',
        },
        market: fallback.market,
        niche: fallback.niche,
        items: fallback.items.map((it) => ({
          id: it.id,
          name: it.name,
          category: it.category,
          tag: it.tag[lang],
          specs: it.specs[lang],
          amenities: it.amenities[lang],
          images: { hero: it.image },
          base_price_cents: it.basePriceCents,
          currency: it.currency,
          vat_rate: it.vatRate,
          status: it.status,
          units_left: it.unitsAvailable,
          formatted_price: formatPrice(it.basePriceCents, it.currency, lang),
        })),
      },
    })
  } catch (error) {
    console.error('Public operator items error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
