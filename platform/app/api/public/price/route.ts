// ============================================================
// POST /api/public/price - Calculate exact VAT & 20% deposit price
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { calculatePrice } from '@/lib/utils/price'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import { z } from 'zod'

const priceCalcSchema = z.object({
  itemId: z.string().min(1).max(100),
  durationValue: z.string().min(1),
  niche: z.string().optional(),
  market: z.string().optional(),
  lang: z.enum(['en', 'ru', 'ar']).default('en'),
})

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const validation = priceCalcSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid input', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { itemId, durationValue, niche, market, lang } = validation.data

    if (isServiceSupabaseConfigured() && UUID_RE.test(itemId)) {
      const supabase = createServiceClient()
      const { data: item } = await supabase
        .from('items')
        .select(`
          base_price_cents,
          currency,
          vat_rate,
          operators!inner (market, niche)
        `)
        .eq('id', itemId)
        .single()

      if (item) {
        const op = item.operators as any
        const [{ data: nicheData }, { data: marketData }] = await Promise.all([
          supabase.from('niches').select('durations').eq('id', op.niche).single(),
          supabase.from('markets').select('vat_rate, currency').eq('id', op.market).single(),
        ])

        const durationOption = nicheData?.durations?.find((d: any) => d.value === durationValue) || {
          mult: 1,
          label: { en: durationValue, ru: durationValue, ar: durationValue },
        }
        const vatRate = Number(marketData?.vat_rate ?? item.vat_rate ?? 0)
        const currency = String(marketData?.currency ?? item.currency ?? 'AED')

        const priceCalc = calculatePrice({
          basePriceCents: item.base_price_cents,
          durationMultiplier: durationOption.mult,
          vatRate,
          currency,
          locale: lang,
        })

        return NextResponse.json({
          success: true,
          data: {
            ...priceCalc.formatted,
            basePriceCents: priceCalc.basePriceCents,
            vatCents: priceCalc.vatCents,
            totalCents: priceCalc.totalCents,
            depositCents: priceCalc.depositCents,
            currency: priceCalc.currency,
            vatRate: priceCalc.vatRate,
            durationLabel: durationOption.label?.[lang] || durationValue,
            durationMultiplier: durationOption.mult,
          },
        })
      }
    }

    // Fallback catalog calculation
    const fb = getFallbackCatalog(niche, market)
    const found = fb.items.find((i) => i.id === itemId) || fb.items[0]
    const dur = fb.niche.durations.find((d) => d.value === durationValue) || fb.niche.durations[0]

    const priceCalc = calculatePrice({
      basePriceCents: found.basePriceCents,
      durationMultiplier: dur.mult,
      vatRate: fb.market.vatRate,
      currency: fb.market.currency,
      locale: lang,
    })

    return NextResponse.json({
      success: true,
      data: {
        ...priceCalc.formatted,
        basePriceCents: priceCalc.basePriceCents,
        vatCents: priceCalc.vatCents,
        totalCents: priceCalc.totalCents,
        depositCents: priceCalc.depositCents,
        currency: priceCalc.currency,
        vatRate: priceCalc.vatRate,
        durationLabel: dur.label[lang],
        durationMultiplier: dur.mult,
      },
    })
  } catch (error) {
    console.error('Public price calculation error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
