import { cookies } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import { getAdminStateBlob } from '@/lib/admin-state-store'
import { getFallbackCatalog, type CatalogItemView } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { getPublicPaymentConfig } from '@/lib/stripe/server'
import { getInstanceBillingState, parseEnabledModules } from '@/lib/instance-config'
import type { Lang } from '@/lib/i18n-ui'
import EmbedClient, { type EmbedMode } from '@/components/EmbedClient'

export const dynamic = 'force-dynamic'

function pickParam(val: string | string[] | undefined): string | null {
  if (typeof val === 'string' && val.trim()) return val.trim()
  if (Array.isArray(val) && val[0]?.trim()) return val[0].trim()
  return null
}

export default async function EmbedPage({
  searchParams = {},
}: {
  searchParams?: Record<string, string | string[] | undefined>
}) {
  const cookieStore = cookies()
  const urlLang = pickParam(searchParams.lang)
  const cookieLang = cookieStore.get('lang')?.value
  const lang: Lang =
    urlLang === 'ru' || urlLang === 'ar' || urlLang === 'en'
      ? urlLang
      : cookieLang === 'ru' || cookieLang === 'ar'
      ? cookieLang
      : 'en'

  const billingState = await getInstanceBillingState()
  if (billingState.status === 'paused') {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="luxury-card max-w-md p-6">
          <h1 className="font-serif-display text-2xl font-semibold">
            {lang === 'ru'
              ? 'Виджет временно приостановлен'
              : lang === 'ar'
              ? 'الخدمة متوقفة مؤقتاً'
              : 'Concierge Widget Temporarily Paused'}
          </h1>
          <p className="mt-2 text-xs opacity-75">
            {lang === 'ru'
              ? 'Пожалуйста, свяжитесь с администратором для продления доступа.'
              : lang === 'ar'
              ? 'يرجى التواصل مع المسؤول لتفعيل الخدمة.'
              : 'Please contact the account administrator to reactivate this concierge desk.'}
          </p>
        </div>
      </main>
    )
  }

  const rawMode = pickParam(searchParams.mode)
  const initialMode: EmbedMode =
    rawMode === 'voice' || rawMode === 'chat' || rawMode === 'catalog' ? rawMode : 'booking'
  const initialItemId = pickParam(searchParams.item)
  const enabledModules = parseEnabledModules(pickParam(searchParams.modules))

  const operatorSlug = pickParam(searchParams.operator)
  const urlNiche = pickParam(searchParams.niche)
  const urlMarket = pickParam(searchParams.market)
  const urlBrand = pickParam(searchParams.brand)
  const urlWa = pickParam(searchParams.wa)
  const urlPaylink = pickParam(searchParams.paylink)
  const urlUsdt = pickParam(searchParams.usdt)
  const runtimeCfg = await getRuntimeSettings()

  let resolvedNicheId = urlNiche || runtimeCfg.niche || 'yacht'
  let resolvedMarketId = urlMarket || runtimeCfg.market || 'dubai'
  let resolvedBrand = urlBrand
  let resolvedWa = urlWa
  let resolvedOperatorId: string | undefined = undefined
  let resolvedPaylink: string | null = urlPaylink || runtimeCfg.payment_link_url || null
  let resolvedUsdtWallet: string | null =
    urlUsdt || runtimeCfg.usdt_trc20_wallet || process.env.NEXT_PUBLIC_USDT_WALLET || null
  const resolvedUsdtBep20Wallet: string | null =
    runtimeCfg.usdt_bep20_wallet || process.env.NEXT_PUBLIC_USDT_BEP20_WALLET || null
  const telegramBotUsername =
    runtimeCfg.telegram_bot_username || process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || null
  let dbCatalogItems: CatalogItemView[] | null = null

  if (operatorSlug && isServiceSupabaseConfigured()) {
    const supabase = createServiceClient()
    const { data: op } = await supabase
      .from('operators')
      .select('*')
      .eq('brand_slug', operatorSlug)
      .eq('is_active', true)
      .single()

    if (op) {
      resolvedOperatorId = op.id
      resolvedNicheId = op.niche
      resolvedMarketId = op.market
      resolvedBrand = urlBrand || op.brand_name
      resolvedWa = urlWa || op.whatsapp
      resolvedPaylink = urlPaylink || op.payment_link_url || null
      resolvedUsdtWallet = urlUsdt || op.usdt_trc20_wallet || resolvedUsdtWallet

      const fbRef = getFallbackCatalog(resolvedNicheId, resolvedMarketId)
      const { data: rows } = await supabase
        .from('items')
        .select('*')
        .eq('operator_id', op.id)
        .in('status', ['available', 'booked'])
        .order('sort_order')

      if (rows && rows.length > 0) {
        dbCatalogItems = rows.map((row: any, idx: number) => {
          const divisor = getCurrencyDivisor(row.currency || fbRef.market.currency)
          const major = row.base_price_cents / divisor
          const isOpen = row.status === 'available' && (row.units_available ?? 1) > 0
          return {
            id: row.id,
            name: row.name,
            category: row.category || 'luxury',
            image:
              row.images?.hero ||
              fbRef.items[idx % fbRef.items.length]?.image ||
              '/images/yacht-hero.webp',
            baseUsd: Math.round(major / fbRef.market.usdRate),
            basePriceCents: row.base_price_cents,
            currency: (row.currency || fbRef.market.currency) as CatalogItemView['currency'],
            vatRate: Number(row.vat_rate ?? fbRef.market.vatRate),
            capacityLabel: {
              en: row.tag?.en || 'VIP Fleet',
              ru: row.tag?.ru || row.tag?.en || 'VIP Флот',
              ar: row.tag?.ar || row.tag?.en || 'أسطول VIP',
            },
            tag: {
              en: row.tag?.en || 'Verified Direct',
              ru: row.tag?.ru || row.tag?.en || 'Прямой оператор',
              ar: row.tag?.ar || row.tag?.en || 'مشغّل مباشر',
            },
            specs: {
              en: row.specs?.en || row.name,
              ru: row.specs?.ru || row.specs?.en || row.name,
              ar: row.specs?.ar || row.specs?.en || row.name,
            },
            amenities: {
              en: row.amenities?.en || [],
              ru: row.amenities?.ru || [],
              ar: row.amenities?.ar || [],
            },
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
  }

  const fallback = getFallbackCatalog(resolvedNicheId, resolvedMarketId)
  let blobCatalogItems: CatalogItemView[] | null = null

  if (!dbCatalogItems && !urlBrand && resolvedNicheId === (runtimeCfg.niche || 'yacht')) {
    const adminBlob = await getAdminStateBlob()
    if (adminBlob && Array.isArray(adminBlob.fleet) && adminBlob.fleet.length > 0) {
      blobCatalogItems = adminBlob.fleet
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
            currency: (row.currency || fallback.market.currency) as CatalogItemView['currency'],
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

  const finalItems = dbCatalogItems || blobCatalogItems || fallback.items
  const runtimeWaDigits = (runtimeCfg.whatsapp || '').replace(/\D/g, '')
  const isPlaceholderWa =
    !runtimeWaDigits ||
    runtimeWaDigits === '971500000000' ||
    runtimeWaDigits === '966500000000' ||
    runtimeWaDigits === '974500000000' ||
    runtimeWaDigits === '968900000000'
  const cleanRuntimeWa = isPlaceholderWa ? null : runtimeCfg.whatsapp
  const finalBrand = resolvedBrand || runtimeCfg.brand_name || fallback.niche.defaultBrand
  const finalWa = resolvedWa || cleanRuntimeWa || fallback.market.defaultWhatsApp

  return (
    <EmbedClient
      initialMode={initialMode}
      initialItemId={initialItemId}
      lang={lang}
      brandName={finalBrand}
      operatorWhatsApp={finalWa}
      operatorId={resolvedOperatorId}
      paymentLinkUrl={resolvedPaylink}
      usdtWallet={resolvedUsdtWallet}
      usdtBep20Wallet={resolvedUsdtBep20Wallet}
      telegramBotUsername={telegramBotUsername}
      onlinePayments={getPublicPaymentConfig()}
      enabledModules={enabledModules}
      market={fallback.market}
      niche={fallback.niche}
      items={finalItems}
    />
  )
}
