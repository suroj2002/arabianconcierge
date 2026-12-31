import { cookies } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import { getAdminStateBlob } from '@/lib/admin-state-store'
import { getFallbackCatalog, MARKETS_CONFIG, convertUsdToMarketMinorUnits, type CatalogItemView } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { getPublicPaymentConfig } from '@/lib/stripe/server'
import { getInstanceBillingState, parseEnabledModules } from '@/lib/instance-config'
import type { Lang } from '@/lib/i18n-ui'
import CatalogClient from '@/components/CatalogClient'
import B2BHomepage from '@/components/B2BHomepage'

export const dynamic = 'force-dynamic'

interface HomePageProps {
  searchParams?: Record<string, string | string[] | undefined>
}

function pickParam(val: string | string[] | undefined): string | null {
  if (typeof val === 'string' && val.trim()) return val.trim()
  if (Array.isArray(val) && val[0]?.trim()) return val[0].trim()
  return null
}

export default async function HomePage({ searchParams = {} }: HomePageProps) {
  const cookieStore = cookies()

  const urlLang = pickParam(searchParams.lang)
  const cookieLang = cookieStore.get('lang')?.value
  const lang: Lang =
    urlLang === 'ru' || urlLang === 'ar' || urlLang === 'en'
      ? urlLang
      : cookieLang === 'ru' || cookieLang === 'ar'
      ? cookieLang
      : 'en'

  const urlTheme = pickParam(searchParams.theme)
  const cookieTheme = cookieStore.get('theme')?.value
  const theme: 'light' | 'dark' =
    urlTheme === 'dark' || urlTheme === 'light'
      ? urlTheme
      : cookieTheme === 'dark'
      ? 'dark'
      : 'light'

  const operatorSlug = pickParam(searchParams.operator)
  const urlNiche = pickParam(searchParams.niche)
  const urlMarket = pickParam(searchParams.market)
  const urlBrand = pickParam(searchParams.brand)
  const urlWa = pickParam(searchParams.wa)
  const urlPaylink = pickParam(searchParams.paylink)
  const urlUsdt = pickParam(searchParams.usdt)
  const urlTrial = pickParam(searchParams.trial)
  const showSetupInitial = pickParam(searchParams.setup) === '1'
  const runtimeCfg = await getRuntimeSettings()
  const billingState = await getInstanceBillingState()

  // Phase 2: Show B2B SaaS Homepage on platform marketing root when no niche/operator/broker params are active
  // and this deployment is not pinned as a dedicated broker storefront.
  const isBrokerOnlyDeployment =
    process.env.INSTANCE_MODE === 'broker' || process.env.BROKER_STOREFRONT_ONLY === 'true'
  const hasStorefrontIntent = Boolean(
    urlNiche ||
      urlMarket ||
      operatorSlug ||
      urlBrand ||
      urlWa ||
      urlPaylink ||
      urlUsdt ||
      urlTrial ||
      showSetupInitial ||
      isBrokerOnlyDeployment
  )
  if (!hasStorefrontIntent) {
    return <B2BHomepage lang={lang} theme={theme} />
  }

  if (billingState.status === 'paused') {
    return (
      <main
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center"
      >
        <div className="luxury-card w-full space-y-3 p-8">
          <h1 className="font-serif-display text-3xl font-semibold">
            {lang === 'ru'
              ? 'Консьерж-сервис временно приостановлен'
              : lang === 'ar'
              ? 'الخدمة متوقفة مؤقتاً'
              : 'Concierge Desk Temporarily Paused'}
          </h1>
          <p className="text-xs leading-relaxed opacity-75">
            {lang === 'ru'
              ? 'Доступ к витрине временно приостановлен. Администратор может возобновить работу в панели /admin.'
              : lang === 'ar'
              ? 'تم إيقاف الواجهة مؤقتاً. يمكن للمسؤول إعادة التفعيل من لوحة /admin.'
              : 'Public reservations are temporarily paused. The account administrator may reactivate service in /admin.'}
          </p>
        </div>
      </main>
    )
  }

  let resolvedNicheId = urlNiche
  let resolvedMarketId = urlMarket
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

  // Load real operator & items from Supabase when ?operator=<slug> is present and DB is configured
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
      // Operator record is authoritative in client-link mode:
      // a shared ?niche=/&market= in the URL must not move the client to another vertical/market.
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
          return {
            id: row.id,
            name: row.name,
            category: row.category || 'luxury',
            image: row.images?.hero || fbRef.items[idx % fbRef.items.length]?.image || '/images/yacht-hero.webp',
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
              en: row.specs?.en || '',
              ru: row.specs?.ru || row.specs?.en || '',
              ar: row.specs?.ar || row.specs?.en || '',
            },
            amenities: {
              en: row.amenities?.en || [],
              ru: row.amenities?.ru || row.amenities?.en || [],
              ar: row.amenities?.ar || row.amenities?.en || [],
            },
            status: row.status === 'available' && (row.units_available ?? 1) > 0 ? 'available' : 'booked',
            unitsAvailable: Number(row.units_available ?? 0),
            nextFreeLabel: row.next_free_time
              ? { en: row.next_free_time, ru: row.next_free_time, ar: row.next_free_time }
              : undefined,
            sketchfabId: row.sketchfab_id || undefined,
            variants: [
              {
                id: 'primary',
                colorHex: '#18181b',
                status: row.status === 'available' && (row.units_available ?? 1) > 0 ? 'available' : 'booked',
                label: { en: 'Primary Edition', ru: 'Основной вариант', ar: 'الإصدار الأساسي' },
              },
            ],
          }
        })
      }
    }
  }

  const fallbackMarketCheck = resolvedMarketId || runtimeCfg.market || 'dubai'
  // Riyadh is landlocked — fall back away from /yacht?market=riyadh to chauffeur
  if (fallbackMarketCheck === 'riyadh' && resolvedNicheId === 'yacht') {
    resolvedNicheId = 'chauffeur'
  }

  const fallback = getFallbackCatalog(resolvedNicheId, resolvedMarketId)
  let blobCatalogItems: CatalogItemView[] | null = null

  // Sync Master /admin Fleet edits (prices, locks, new models) onto the operator's active niche storefront!
  // Always convert currency & price cleanly into the active market's currency (AED / SAR / QAR / OMR).
  if (!dbCatalogItems && !urlBrand && (!resolvedNicheId || resolvedNicheId === (runtimeCfg.niche || 'yacht'))) {
    const adminBlob = await getAdminStateBlob()
    if (adminBlob && Array.isArray(adminBlob.fleet) && adminBlob.fleet.length > 0) {
      blobCatalogItems = adminBlob.fleet
        .filter((f) => f.status !== 'inactive')
        .map((row, idx) => {
          const matchedSeed = fallback.items.find((it) => it.id === row.id)
          const srcCurrency = row.currency || 'AED'
          const srcDivisor = getCurrencyDivisor(srcCurrency)
          const srcMajor = row.base_price_cents / srcDivisor
          const srcRate =
            srcCurrency === 'SAR'
              ? MARKETS_CONFIG.riyadh.usdRate
              : srcCurrency === 'QAR'
              ? MARKETS_CONFIG.doha.usdRate
              : srcCurrency === 'OMR'
              ? MARKETS_CONFIG.muscat.usdRate
              : MARKETS_CONFIG.dubai.usdRate
          const derivedUsd = matchedSeed ? matchedSeed.baseUsd : Math.round(srcMajor / srcRate)
          const targetPriceCents =
            srcCurrency === fallback.market.currency
              ? row.base_price_cents
              : convertUsdToMarketMinorUnits(derivedUsd, fallback.market.id)
          const targetDivisor = getCurrencyDivisor(fallback.market.currency)
          const baseUsd =
            srcCurrency === fallback.market.currency
              ? Math.round(srcMajor / fallback.market.usdRate)
              : Math.round(targetPriceCents / targetDivisor / fallback.market.usdRate)
          const isOpen = row.status === 'available' && (row.units_available ?? 1) > 0
          return {
            id: row.id,
            name: row.name,
            category: row.category || matchedSeed?.category || 'luxury',
            image:
              row.images?.hero ||
              matchedSeed?.image ||
              fallback.items[idx % fallback.items.length]?.image ||
              '/images/yacht-hero.webp',
            baseUsd,
            basePriceCents: targetPriceCents,
            currency: fallback.market.currency,
            vatRate: fallback.market.vatRate,
            capacityLabel: matchedSeed?.capacityLabel || {
              en: 'VIP Direct Fleet',
              ru: 'Прямой VIP флот',
              ar: 'أسطول VIP مباشر',
            },
            tag: matchedSeed?.tag || {
              en: 'Verified Direct',
              ru: 'Прямой оператор',
              ar: 'مشغّل مباشر',
            },
            specs: {
              en: row.specs?.en || matchedSeed?.specs.en || row.name,
              ru: row.specs?.ru || row.specs?.en || matchedSeed?.specs.ru || row.name,
              ar: row.specs?.ar || row.specs?.en || matchedSeed?.specs.ar || row.name,
            },
            amenities: matchedSeed?.amenities || { en: [], ru: [], ar: [] },
            status: isOpen ? 'available' : 'booked',
            unitsAvailable: isOpen ? Math.max(1, Number(row.units_available ?? 1)) : 0,
            nextFreeLabel: matchedSeed?.nextFreeLabel,
            variants: matchedSeed?.variants
              ? matchedSeed.variants.map((v) => ({
                  ...v,
                  status: isOpen ? v.status : 'booked',
                }))
              : [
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

  const finalItems = dbCatalogItems || blobCatalogItems || fallback.items
  const runtimeWaDigits = (runtimeCfg.whatsapp || '').replace(/\D/g, '')
  const isPlaceholderWa =
    !runtimeWaDigits ||
    runtimeWaDigits === '971500000000' ||
    runtimeWaDigits === '966500000000' ||
    runtimeWaDigits === '974500000000' ||
    runtimeWaDigits === '968900000000'
  const cleanRuntimeWa = isPlaceholderWa ? null : runtimeCfg.whatsapp
  const finalBrand = resolvedBrand || fallback.niche.defaultBrand
  const finalWa = resolvedWa || cleanRuntimeWa || fallback.market.defaultWhatsApp
  // Client links (brand / operator slug / operator WhatsApp) lock the page to that operator:
  // niche & market explorer pills are hidden so end clients can't wander to another vertical.
  const isBespokeBrandView = Boolean(urlBrand || operatorSlug || urlWa)
  const isDemoCatalog = !dbCatalogItems && !isBespokeBrandView && !isBrokerOnlyDeployment

  return (
    <CatalogClient
      lang={lang}
      theme={theme}
      brandName={finalBrand}
      operatorWhatsApp={finalWa}
      operatorId={resolvedOperatorId}
      paymentLinkUrl={resolvedPaylink}
      usdtWallet={resolvedUsdtWallet}
      usdtBep20Wallet={resolvedUsdtBep20Wallet}
      telegramBotUsername={telegramBotUsername}
      onlinePayments={getPublicPaymentConfig()}
      enabledModules={parseEnabledModules(pickParam(searchParams.modules))}
      isBespokeBrandView={isBespokeBrandView}
      isDemoCatalog={isDemoCatalog}
      showSetupInitial={showSetupInitial}
      market={fallback.market}
      niche={fallback.niche}
      items={finalItems}
    />
  )
}
