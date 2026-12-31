// ============================================================
// GET /api/public/catalog — Headless REST Catalog & Slot Status API
// Enables custom-designed client websites to fetch live fleet,
// variants, pricing, and payment capabilities from their engine.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import { getAdminStateBlob } from '@/lib/admin-state-store'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { getPublicPaymentConfig } from '@/lib/stripe/server'
import { parseEnabledModules } from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const nicheParam = sp.get('niche')
    const marketParam = sp.get('market')
    const operatorSlug = sp.get('operator')
    const runtimeCfg = await getRuntimeSettings()

    const fallback = getFallbackCatalog(
      nicheParam || runtimeCfg.niche || 'yacht',
      marketParam || runtimeCfg.market || 'dubai'
    )

    let items = fallback.items
    let brandName = sp.get('brand') || runtimeCfg.brand_name || fallback.niche.defaultBrand

    if (operatorSlug && isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: op } = await supabase
        .from('operators')
        .select('*')
        .eq('brand_slug', operatorSlug)
        .eq('is_active', true)
        .single()

      if (op) {
        brandName = sp.get('brand') || op.brand_name
        const { data: rows } = await supabase
          .from('items')
          .select('*')
          .eq('operator_id', op.id)
          .in('status', ['available', 'booked'])
          .order('sort_order')

        if (rows && rows.length > 0) {
          items = rows.map((row: any, idx: number) => {
            const divisor = getCurrencyDivisor(row.currency || fallback.market.currency)
            const major = row.base_price_cents / divisor
            const isOpen = row.status === 'available' && (row.units_available ?? 1) > 0
            return {
              id: row.id,
              name: row.name,
              category: row.category || 'luxury',
              image:
                row.images?.hero ||
                fallback.items[idx % fallback.items.length]?.image ||
                '/images/yacht-hero.webp',
              baseUsd: Math.round(major / fallback.market.usdRate),
              basePriceCents: row.base_price_cents,
              currency: row.currency || fallback.market.currency,
              vatRate: Number(row.vat_rate ?? fallback.market.vatRate),
              capacityLabel: row.tag || { en: 'VIP Fleet', ru: 'VIP Флот', ar: 'أسطول VIP' },
              tag: row.tag || { en: 'Verified Direct', ru: 'Прямой оператор', ar: 'مشغّل مباشر' },
              specs: row.specs || { en: row.name, ru: row.name, ar: row.name },
              amenities: row.amenities || { en: [], ru: [], ar: [] },
              status: isOpen ? 'available' : 'booked',
              unitsAvailable: Number(row.units_available ?? 0),
              variants: [
                {
                  id: 'primary',
                  colorHex: '#d4af37',
                  status: isOpen ? 'available' : 'booked',
                  label: { en: 'Primary Edition', ru: 'Основной вариант', ar: 'الإصدار الأساسي' },
                },
              ],
            }
          })
        }
      }
    } else if (!sp.get('brand') && (!nicheParam || nicheParam === (runtimeCfg.niche || 'yacht'))) {
      const adminBlob = await getAdminStateBlob()
      if (adminBlob && Array.isArray(adminBlob.fleet) && adminBlob.fleet.length > 0) {
        items = adminBlob.fleet
          .filter((f) => f.status !== 'inactive')
          .map((row, idx) => {
            const seed = fallback.items.find((it) => it.id === row.id)
            const divisor = getCurrencyDivisor(row.currency || fallback.market.currency)
            const major = row.base_price_cents / divisor
            const isOpen = row.status === 'available' && (row.units_available ?? 1) > 0
            return {
              id: row.id,
              name: row.name,
              category: row.category || seed?.category || 'luxury',
              image:
                row.images?.hero ||
                seed?.image ||
                fallback.items[idx % fallback.items.length]?.image ||
                '/images/yacht-hero.webp',
              baseUsd: Math.round(major / fallback.market.usdRate),
              basePriceCents: row.base_price_cents,
              currency: row.currency || fallback.market.currency,
              vatRate: fallback.market.vatRate,
              capacityLabel: seed?.capacityLabel || {
                en: 'VIP Direct Fleet',
                ru: 'Прямой VIP флот',
                ar: 'أسطول VIP مباشر',
              },
              tag: seed?.tag || {
                en: 'Verified Direct',
                ru: 'Прямой оператор',
                ar: 'مشغّل مباشر',
              },
              specs: {
                en: row.specs?.en || seed?.specs.en || row.name,
                ru: row.specs?.ru || row.specs?.en || seed?.specs.ru || row.name,
                ar: row.specs?.ar || row.specs?.en || seed?.specs.ar || row.name,
              },
              amenities: seed?.amenities || { en: [], ru: [], ar: [] },
              status: isOpen ? 'available' : 'booked',
              unitsAvailable: isOpen ? Math.max(1, Number(row.units_available ?? 1)) : 0,
              variants: seed?.variants
                ? seed.variants.map((v) => ({ ...v, status: isOpen ? v.status : 'booked' }))
                : [
                    {
                      id: 'primary',
                      colorHex: '#d4af37',
                      status: isOpen ? 'available' : 'booked',
                      label: {
                        en: 'Primary Edition',
                        ru: 'Основной вариант',
                        ar: 'الإصدار الأساسي',
                      },
                    },
                  ],
            }
          })
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        brandName,
        market: fallback.market,
        niche: fallback.niche,
        items,
        onlinePayments: getPublicPaymentConfig(),
        enabledModules: parseEnabledModules(sp.get('modules')),
      },
    })
  } catch (err) {
    console.error('Headless catalog API error:', err)
    return NextResponse.json({ success: false, error: 'Failed to load catalog' }, { status: 500 })
  }
}
