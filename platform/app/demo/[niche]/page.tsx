import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import { getPublicPaymentConfig } from '@/lib/stripe/server'
import { parseEnabledModules } from '@/lib/instance-config'
import type { Lang, NicheId } from '@/lib/types/database'
import CatalogClient from '@/components/CatalogClient'

export const dynamic = 'force-dynamic'

const VALID_NICHES = new Set<NicheId>(['yacht', 'rental', 'chauffeur', 'stays'])

export default function DemoNichePage({
  params,
  searchParams = {},
}: {
  params: { niche: string }
  searchParams?: { market?: string; lang?: string; theme?: string }
}) {
  const nicheParam = params.niche as NicheId
  if (!VALID_NICHES.has(nicheParam)) {
    notFound()
  }

  const cookieStore = cookies()
  const rawLang = searchParams.lang || cookieStore.get('lang')?.value
  const lang: Lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
  const theme: 'light' | 'dark' =
    (searchParams.theme || cookieStore.get('theme')?.value) === 'dark' ? 'dark' : 'light'

  const marketParam = searchParams.market || 'dubai'
  const resolvedNiche: NicheId =
    marketParam === 'riyadh' && nicheParam === 'yacht' ? 'chauffeur' : nicheParam

  const fallback = getFallbackCatalog(resolvedNiche, marketParam)

  return (
    <CatalogClient
      lang={lang}
      theme={theme}
      brandName={fallback.niche.defaultBrand}
      operatorWhatsApp=""
      paymentLinkUrl={null}
      usdtWallet={null}
      usdtBep20Wallet={null}
      telegramBotUsername={null}
      onlinePayments={getPublicPaymentConfig()}
      enabledModules={parseEnabledModules(null)}
      isBespokeBrandView={false}
      isDemoCatalog={true}
      showSetupInitial={false}
      market={fallback.market}
      niche={fallback.niche}
      items={fallback.items}
    />
  )
}
