'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Crown, Mic, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import type { CatalogItemView, MarketConfig, NicheConfig } from '@/lib/catalog-fallback'
import type { MarketId, NicheId } from '@/lib/types/database'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { t, type Lang } from '@/lib/i18n-ui'
import LanguageSwitch from './LanguageSwitch'
import ThemeToggle from './ThemeToggle'
import BookingModal, { type ChatHistoryEntry } from './BookingModal'
import AiConciergeWidget from './AiConciergeWidget'
import VoiceConciergeModal from './VoiceConciergeModal'
import SetupGeneratorModal from './SetupGeneratorModal'
import { getActiveTrialContext, trackTrialStep } from '@/lib/trial-client'

interface CatalogClientProps {
  lang: Lang
  theme: 'light' | 'dark'
  brandName: string
  operatorWhatsApp: string
  operatorId?: string
  paymentLinkUrl?: string | null
  usdtWallet?: string | null
  usdtBep20Wallet?: string | null
  telegramBotUsername?: string | null
  onlinePayments?: { stripeEnabled: boolean; ziinaEnabled: boolean }
  enabledModules?: { booking: boolean; chat: boolean; voice: boolean; crypto: boolean }
  isBespokeBrandView: boolean
  isDemoCatalog?: boolean
  showSetupInitial: boolean
  market: MarketConfig
  niche: NicheConfig
  items: CatalogItemView[]
}

const NICHE_PILLS: Array<{ id: NicheId; label: Record<Lang, string> }> = [
  { id: 'yacht', label: { en: 'Superyachts', ru: 'Яхты VIP', ar: 'اليخوت الفاخرة' } },
  { id: 'chauffeur', label: { en: 'Protocol Chauffeur', ru: 'Водитель VIP', ar: 'سائق خاص' } },
  { id: 'rental', label: { en: 'Exotic Supercars', ru: 'Суперкары', ar: 'سيارات خارقة' } },
  { id: 'stays', label: { en: 'Private Villas', ru: 'Виллы', ar: 'فلل خاصة' } },
]

const MARKET_PILLS: Array<{ id: MarketId; label: Record<Lang, string> }> = [
  { id: 'dubai', label: { en: 'Dubai', ru: 'Дубай', ar: 'دبي' } },
  { id: 'riyadh', label: { en: 'Riyadh', ru: 'Эр-Рияд', ar: 'الرياض' } },
  { id: 'jeddah', label: { en: 'Jeddah', ru: 'Джидда', ar: 'جدة' } },
  { id: 'doha', label: { en: 'Doha', ru: 'Доха', ar: 'الدوحة' } },
  { id: 'muscat', label: { en: 'Muscat', ru: 'Маскат', ar: 'مسقط' } },
]

function formatCardPrice(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency)
  const major = amountCents / divisor
  return `${major.toLocaleString('en-US', {
    minimumFractionDigits: divisor === 1000 ? 2 : 0,
    maximumFractionDigits: divisor === 1000 ? 2 : 0,
  })} ${currency}`
}

export default function CatalogClient({
  lang,
  theme,
  brandName,
  operatorWhatsApp,
  operatorId,
  paymentLinkUrl,
  usdtWallet,
  usdtBep20Wallet,
  telegramBotUsername,
  onlinePayments,
  enabledModules = { booking: true, chat: true, voice: true, crypto: true },
  isBespokeBrandView,
  isDemoCatalog = false,
  showSetupInitial,
  market,
  niche,
  items,
}: CatalogClientProps) {
  const [selectedBooking, setSelectedBooking] = useState<{
    item: CatalogItemView
    variantId?: string
  } | null>(null)
  const [showVoiceModal, setShowVoiceModal] = useState(false)
  const [showSetup, setShowSetup] = useState(showSetupInitial)

  const [lockedVariantKeys, setLockedVariantKeys] = useState<
    Record<string, { state: 'locked' | 'hold'; refCode: string }>
  >({})
  const [cardVariantChoice, setCardVariantChoice] = useState<Record<string, string>>({})

  const [aiMessages, setAiMessages] = useState<ChatHistoryEntry[]>([
    { role: 'assistant', text: t(lang, 'aiGreeting') },
  ])

  useEffect(() => {
    setAiMessages([{ role: 'assistant', text: t(lang, 'aiGreeting') }])
  }, [lang, niche.id, market.id])

  // Track broker trial link open, heartbeat dwell time, and page leave (no-op for regular clients)
  useEffect(() => {
    if (!getActiveTrialContext()) return
    trackTrialStep('opened', { detail: `${niche.id}/${market.id}`, lang })
    const timer = setInterval(() => {
      trackTrialStep('heartbeat', { dwellAddSec: 15, lang })
    }, 15000)
    const onUnload = () => trackTrialStep('leave', { dwellAddSec: 5, lang, useBeacon: true })
    window.addEventListener('beforeunload', onUnload)
    return () => {
      clearInterval(timer)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [niche.id, market.id, lang])

  const waDigits = operatorWhatsApp.replace(/\D/g, '') || market.defaultWhatsApp
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    `${t(lang, 'waHelloPrefix')} ${brandName}! ${t(lang, 'waHelloSuffix')} ${market.city[lang]}.`
  )}`

  const getOpenVariants = (item: CatalogItemView) =>
    item.variants.filter(
      (v) => v.status === 'available' && !lockedVariantKeys[`${item.id}:${v.id}`]
    )

  const flagship = items.find((i) => getOpenVariants(i).length > 0) || items[0]
  const flagshipOpenVariants = flagship ? getOpenVariants(flagship) : []
  const flagshipChosenVariant =
    flagship &&
    cardVariantChoice[flagship.id] &&
    flagshipOpenVariants.some((v) => v.id === cardVariantChoice[flagship.id])
      ? cardVariantChoice[flagship.id]
      : flagshipOpenVariants[0]?.id

  const lockedItemIds = [
    ...items.flatMap((it) =>
      it.variants
        .filter((v) => v.status !== 'available' || Boolean(lockedVariantKeys[`${it.id}:${v.id}`]))
        .map((v) => `${it.id}:${v.id}`)
    ),
  ]

  function handleSlotLocked(
    itemId: string,
    variantId: string,
    state: 'locked' | 'hold',
    refCode: string
  ) {
    setLockedVariantKeys((prev) => ({
      ...prev,
      [`${itemId}:${variantId}`]: { state, refCode },
    }))
  }

  function openBookingModal(item: CatalogItemView, variantId?: string) {
    trackTrialStep('booking_open', { detail: item.name, lang })
    setSelectedBooking({ item, variantId })
  }

  function openVoiceModal() {
    trackTrialStep('voice_open', { detail: flagship?.name || niche.id, lang })
    setShowVoiceModal(true)
  }

  const brandInitial = (brandName || 'A').trim().charAt(0).toUpperCase()

  return (
    <main data-niche={niche.id} className="min-h-screen pb-28 md:pb-14">
      {/* Floating Iridescent Pearl Header */}
      <header className="sticky top-3 z-30 mx-3 flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 shadow-xl backdrop-blur-2xl sm:mx-auto sm:max-w-6xl sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="btn-gold-luxury hidden h-9 w-9 shrink-0 items-center justify-center rounded-full font-serif-display text-base font-bold sm:flex">
            {brandInitial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-serif-display text-[13px] font-bold tracking-[0.05em] [unicode-bidi:plaintext] sm:text-lg sm:tracking-[0.12em]">
                {brandName}
              </span>
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 md:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span>{t(lang, 'liveDeskOnline')}</span>
              </span>
              {isDemoCatalog && (
                <span className="hidden shrink-0 rounded-full border border-[var(--ring)]/40 bg-[var(--ring)]/10 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--ring)] lg:inline-flex">
                  {t(lang, 'demoProofBadge')}
                </span>
              )}
            </div>
            <div className="truncate text-[10px] font-medium uppercase tracking-wider opacity-65">
              {market.city[lang]} · {market.country[lang]} · <bdi dir="ltr">{market.airport}</bdi>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowVoiceModal(true)}
            className="hidden items-center gap-1.5 rounded-full border border-[var(--ring)]/50 bg-[var(--ring)]/10 px-3 py-1.5 text-[11px] font-bold text-[var(--ring)] transition hover:bg-[var(--ring)]/20 sm:inline-flex"
          >
            <Mic size={13} />
            <span>{t(lang, 'voiceShortBtn')}</span>
          </button>
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </header>

      {/* Phase 3: Visible Interactive Demo Indicator (distinguishes demo from real broker storefronts) */}
      {isDemoCatalog && (
        <div className="mx-auto mt-3 max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--ring)]/35 bg-[var(--ring)]/10 px-4 py-2 text-xs font-semibold text-[var(--foreground)]">
            <span>ℹ️ {t(lang, 'demoBadge')}</span>
            <Link href={`/book-demo?lang=${lang}`} className="font-bold text-[var(--ring)] underline">
              {lang === 'ru' ? 'Заказать внедрение →' : lang === 'ar' ? 'اطلب تفعيل منصتك ←' : 'Request Real Setup →'}
            </Link>
          </div>
        </div>
      )}

      {/* Subtle Vertical & City Explorer on Root Portal */}
      {!isBespokeBrandView && (
        <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {NICHE_PILLS.filter((np) => !(market.id === 'riyadh' && np.id === 'yacht')).map((np) => (
              <Link
                key={np.id}
                href={`/${np.id}?market=${market.id}&lang=${lang}`}
                className={
                  'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ' +
                  (np.id === niche.id
                    ? 'btn-gold-luxury border-transparent font-bold text-white'
                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--ring)]')
                }
              >
                {np.label[lang]}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] p-1">
            {MARKET_PILLS.map((mp) => (
              <Link
                key={mp.id}
                href={`/${mp.id === 'riyadh' && niche.id === 'yacht' ? 'chauffeur' : niche.id}?market=${mp.id}&lang=${lang}`}
                className={
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition ' +
                  (mp.id === market.id
                    ? 'bg-[var(--muted)] font-bold text-[var(--ring)]'
                    : 'text-[var(--foreground)] opacity-85 hover:opacity-100')
                }
              >
                {mp.label[lang]}
              </Link>
            ))}
            <Link
              href={`/admin?niche=${niche.id}&brand=${encodeURIComponent(brandName)}&sandbox=1`}
              className="ms-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-emerald-700"
            >
              {lang === 'ru' ? 'Тест Админки' : lang === 'ar' ? 'تجربة الإدارة' : 'Try Admin'}
            </Link>
          </div>
        </div>
      )}

      {/* Cinematic Split Hero Showcase */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-7 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ring)]/35 bg-[var(--ring)]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ring)] rtl:tracking-normal">
            <Crown size={13} />
            <span>
              {market.hub[niche.id][lang]} · {niche.badge[lang]}
            </span>
          </div>

          <h1 className="foil-shimmer-text font-serif-display mt-3.5 text-4xl font-bold leading-[1.06] sm:text-5xl lg:text-[3.55rem]">
            {niche.title[lang]}
          </h1>
          <p className="mt-3.5 max-w-xl text-sm leading-relaxed opacity-80 sm:text-[15px]">
            {niche.subtitle[lang]}
          </p>

          {/* Trust & Guarantee Pills */}
          <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-semibold">
              <ShieldCheck size={13} className="text-[var(--ring)]" />
              <span>{isDemoCatalog ? t(lang, 'demoProofBadge') : t(lang, 'proofVerified')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-semibold">
              <Zap size={13} className="text-[var(--ring)]" />
              <span>{t(lang, 'proofInstant')}</span>
            </span>
          </div>

          {/* Flagship Spotlight Glass Card */}
          {flagship && (
            <div id="flagship-card" className="luxury-card mt-6">
              {/* Mobile-only flagship photo at TOP of the first card */}
              <div className="relative lg:hidden">
                <img
                  src={flagship.image || '/images/yacht-hero.webp'}
                  alt={flagship.name || brandName}
                  className="h-60 w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <span className="absolute end-3 top-3 rounded-full border border-emerald-400/40 bg-emerald-950/90 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur-md">
                  {flagshipOpenVariants.length > 0
                    ? `${flagshipOpenVariants.length}/${flagship.variants.length} · ${t(lang, 'availableNow')}`
                    : t(lang, 'reservedSlot')}
                </span>
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
                    {flagship.tag[lang]}
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-[11px] font-semibold">
                    {flagship.capacityLabel[lang]}
                  </span>
                </div>

                <h2 className="font-serif-display mt-1.5 text-2xl font-semibold sm:text-[1.75rem]">
                  {flagship.name}
                </h2>

                <p className="mt-1.5 text-2xl font-extrabold sm:text-3xl">
                  <bdi dir="ltr">{formatCardPrice(flagship.basePriceCents, flagship.currency)}</bdi>{' '}
                  <span className="text-xs font-normal opacity-65">
                    (<bdi dir="ltr">~${flagship.baseUsd.toLocaleString()}</bdi>) {niche.unitLabel[lang]}
                  </span>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed opacity-75">{flagship.specs[lang]}</p>

                {/* Flagship Interactive Color / Hull Chips */}
                {flagship.variants.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {flagship.variants.map((v) => {
                      const lockInfo = lockedVariantKeys[`${flagship.id}:${v.id}`]
                      const open = v.status === 'available' && !lockInfo
                      const isSelected = flagshipChosenVariant === v.id
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={!open}
                          onClick={() =>
                            setCardVariantChoice((prev) => ({ ...prev, [flagship.id]: v.id }))
                          }
                          className={
                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ' +
                            (!open
                              ? 'cursor-not-allowed border-[var(--border)] opacity-40 line-through'
                              : isSelected
                              ? 'border-[var(--ring)] bg-[var(--ring)]/15 text-[var(--foreground)]'
                              : 'border-[var(--border)] opacity-80 hover:border-[var(--ring)]')
                          }
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                            style={{ backgroundColor: v.colorHex }}
                          />
                          <span>{v.label[lang]}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Primary Liquid Gold CTA + Live Voice AI / Callback + WhatsApp */}
                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBooking({ item: flagship, variantId: flagshipChosenVariant })
                    }
                    className="btn-gold-luxury rounded-full px-4 py-3.5 text-center text-xs font-extrabold uppercase tracking-wider sm:col-span-2"
                  >
                    {t(lang, 'bookThis')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowVoiceModal(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--ring)]/60 bg-[var(--ring)]/10 px-4 py-3 text-xs font-bold text-[var(--ring)] transition hover:bg-[var(--ring)]/20"
                  >
                    <Mic size={14} />
                    <span className="truncate">{t(lang, 'speakToAiBtn')}</span>
                  </button>

                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--muted)]/50 px-4 py-3 text-center text-xs font-bold transition hover:border-[var(--ring)]"
                  >
                    {t(lang, 'askWa')}
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Iridescent Framed Visual Showcase */}
        <div className="relative hidden lg:col-span-6 lg:block">
          <div className="iridescent-frame">
            <div className="relative overflow-hidden rounded-[1.78rem] bg-black">
              <img
                src={flagship?.image || '/images/yacht-hero.webp'}
                alt={flagship?.name || brandName}
                className="h-[545px] w-full object-cover transition duration-700 hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />

              {/* Top Floating Live Availability Pill */}
              {flagship && (
                <div className="hero-float-card absolute end-4 top-4 z-10 flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-emerald-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  <span>
                    <bdi dir="ltr">
                      {flagshipOpenVariants.length}/{flagship.variants.length}
                    </bdi>{' '}
                    · {t(lang, 'availableNow')}
                  </span>
                </div>
              )}

              {/* Bottom High-Contrast Pearl / Obsidian Overlay Card */}
              <div className="hero-float-card absolute inset-x-4 bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-xs">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--ring)]">
                    <bdi dir="ltr">{market.airport}</bdi> · {t(lang, 'vipDesk')}
                  </p>
                  <p className="font-serif-display text-xl font-bold text-[var(--card-foreground)]">{flagship?.name}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {market.payBadges.map((b) => (
                    <span
                      key={b}
                      className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-[11px] font-bold text-[var(--foreground)]"
                    >
                      <bdi dir="ltr">{b}</bdi>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Minimal Luxury Client Trust Line (Internal tech features moved to Admin Panel) */}
      <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <div className="luxury-panel flex flex-wrap items-center justify-center gap-x-8 gap-y-2.5 rounded-2xl px-5 py-3.5 text-xs font-semibold sm:rounded-full sm:px-6">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>{lang === 'ru' ? '0% комиссии брокера' : lang === 'ar' ? '0% عمولة وسيط' : '0% broker commission'}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <Zap size={14} className="text-[var(--ring)]" />
            <span>{lang === 'ru' ? 'Мгновенный QR-ваучер' : lang === 'ar' ? 'قسيمة QR فورية' : 'Instant QR voucher'}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <Crown size={14} className="text-[var(--ring)]" />
            <span>{lang === 'ru' ? 'Бесплатная отмена за 24 ч' : lang === 'ar' ? 'إلغاء مجاني قبل 24 ساعة' : 'Free cancellation 24h prior'}</span>
          </span>
        </div>
      </section>

      {/* Verified Fleet & Per-Color/Unit Live Availability Grid */}
      <section id="collection" className="mx-auto max-w-6xl scroll-mt-28 px-4 pb-12 pt-2 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ring)] rtl:tracking-normal">
              {isDemoCatalog
                ? t(lang, 'demoCollection')
                : niche.id === 'stays'
                ? lang === 'ru'
                  ? 'Проверенные виллы и расписание'
                  : lang === 'ar'
                  ? 'الفلل المعتمدة والتوفر المباشر'
                  : 'Verified Villas & Availability'
                : t(lang, 'collection')}
            </p>
            <h2 className="font-serif-display mt-1 text-3xl font-semibold sm:text-4xl">
              {t(lang, 'collectionTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowVoiceModal(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ring)]/50 bg-[var(--card)] px-4 py-2 text-xs font-bold text-[var(--ring)] transition hover:bg-[var(--ring)]/15"
          >
            <Sparkles size={14} />
            <span>{t(lang, 'speakToAiBtn')}</span>
          </button>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {(items.length > 1 && flagship ? items.filter((i) => i.id !== flagship.id) : items).map((item) => {
            const openVariants = getOpenVariants(item)
            const allBooked = openVariants.length === 0
            const activeVariantId =
              cardVariantChoice[item.id] &&
              openVariants.some((v) => v.id === cardVariantChoice[item.id])
                ? cardVariantChoice[item.id]
                : openVariants[0]?.id

            return (
              <article key={item.id} className="luxury-card group flex flex-col justify-between">
                <div>
                  <div className="relative overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-56 w-full object-cover transition duration-700 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                    {allBooked ? (
                      <span className="absolute end-3 top-3 rounded-full border border-amber-300/30 bg-neutral-950/90 px-3 py-1 text-[11px] font-bold text-amber-200 backdrop-blur-md">
                        {t(lang, 'reservedSlot')}
                      </span>
                    ) : (
                      <span className="absolute end-3 top-3 rounded-full border border-emerald-400/35 bg-emerald-950/90 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur-md">
                        <bdi dir="ltr">
                          {openVariants.length}/{item.variants.length}
                        </bdi>{' '}
                        · {t(lang, 'availableNow')}
                      </span>
                    )}
                    <span className="absolute bottom-3 start-3 rounded-full border border-white/20 bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                      {item.capacityLabel[lang]}
                    </span>
                  </div>

                  <div className="p-5 pb-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
                      <span className="truncate">{item.tag[lang]}</span>
                    </div>
                    <h3 className="font-serif-display mt-1 text-2xl font-semibold leading-snug">
                      {item.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed opacity-75">{item.specs[lang]}</p>

                    {/* Per-Color / Per-Unit Live Availability Chips */}
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {item.variants.map((v) => {
                        const lockInfo = lockedVariantKeys[`${item.id}:${v.id}`]
                        const open = v.status === 'available' && !lockInfo
                        const isSelected = activeVariantId === v.id
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={!open}
                            onClick={() => {
                              trackTrialStep('catalog_variant', { detail: `${item.name} · ${v.label[lang]}`, lang })
                              setCardVariantChoice((prev) => ({ ...prev, [item.id]: v.id }))
                            }}
                            title={
                              open
                                ? `${v.label[lang]} — ${t(lang, 'availableShort')}`
                                : `${v.label[lang]} — ${t(lang, 'bookedShort')}`
                            }
                            className={
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ' +
                              (!open
                                ? 'cursor-not-allowed border-[var(--border)] opacity-40 line-through'
                                : isSelected
                                ? 'border-[var(--ring)] bg-[var(--ring)]/15 text-[var(--foreground)]'
                                : 'border-[var(--border)] opacity-80 hover:border-[var(--ring)]')
                            }
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                              style={{ backgroundColor: v.colorHex }}
                            />
                            <span className="max-w-[140px] truncate">{v.label[lang]}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2">
                  <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-3.5">
                    <p className="text-xl font-extrabold">
                      <bdi dir="ltr">{formatCardPrice(item.basePriceCents, item.currency)}</bdi>
                    </p>
                    <span className="text-xs opacity-65">
                      (<bdi dir="ltr">~${item.baseUsd.toLocaleString()}</bdi>) {niche.unitLabel[lang]}
                    </span>
                  </div>

                  {allBooked ? (
                    <div className="mt-3.5 rounded-full border border-[var(--border)] bg-[var(--muted)] py-3 text-center text-xs font-semibold opacity-75">
                      {item.nextFreeLabel?.[lang]
                        ? `${t(lang, 'nextFree')} ${item.nextFreeLabel[lang]}`
                        : t(lang, 'reservedSlot')}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openBookingModal(item, activeVariantId)
                      }
                      className="btn-gold-luxury mt-3.5 w-full rounded-full py-3 text-xs font-extrabold uppercase tracking-wider"
                    >
                      {t(lang, 'book')}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Clean RTL-safe Footer */}
      <footer className="mx-auto max-w-6xl border-t border-[var(--border)] px-4 pb-8 pt-6 text-xs opacity-75 sm:px-6 md:pe-44">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-semibold text-[var(--ring)]">{brandName}</span> · {market.city[lang]},{' '}
            {market.country[lang]} ·{' '}
            {isDemoCatalog ? (
              <Link href={`/book-demo?lang=${lang}`} className="underline">
                {lang === 'ru'
                  ? 'Запросить консультацию по платформе'
                  : lang === 'ar'
                  ? 'استشارة المنصة التفاعلية'
                  : 'Platform Consultation (Interactive Demo)'}
              </Link>
            ) : (
              <a href={`tel:+${waDigits}`} className="underline">
                <bdi dir="ltr">+{waDigits}</bdi>
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/legal/privacy?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
              className="underline opacity-80 hover:opacity-100"
            >
              {lang === 'ru' ? 'Конфиденциальность' : lang === 'ar' ? 'الخصوصية' : 'Privacy'}
            </Link>
            <Link
              href={`/legal/terms?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
              className="underline opacity-80 hover:opacity-100"
            >
              {lang === 'ru' ? 'Условия' : lang === 'ar' ? 'الشروط' : 'Terms'}
            </Link>
            <Link
              href={`/legal/refund?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
              className="underline opacity-80 hover:opacity-100"
            >
              {lang === 'ru' ? 'Возврат' : lang === 'ar' ? 'الاسترداد' : 'Refund Policy'}
            </Link>
            <span>· {t(lang, 'footerRights')}</span>
          </div>
        </div>
        {isDemoCatalog && <p className="mt-3 text-[11px] opacity-60">{t(lang, 'demoNote')}</p>}
      </footer>

      {/* Mobile Sticky Glass Conversion Bar */}
      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-3 gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card-solid)]/95 p-1.5 shadow-2xl backdrop-blur-2xl md:hidden">
        {enabledModules.voice ? (
          <button
            type="button"
            onClick={openVoiceModal}
            className="inline-flex items-center justify-center gap-1 truncate rounded-full border border-[var(--ring)]/40 bg-[var(--ring)]/10 px-2 py-2.5 text-center text-[11px] font-bold text-[var(--ring)]"
          >
            <Mic size={13} />
            <span className="truncate">{t(lang, 'voiceShortBtn')}</span>
          </button>
        ) : (
          <span />
        )}
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate rounded-full px-2 py-2.5 text-center text-[11px] font-bold"
        >
          {t(lang, 'whatsapp')}
        </a>
        <button
          type="button"
          onClick={() =>
            flagship && openBookingModal(flagship, flagshipChosenVariant)
          }
          className="btn-gold-luxury truncate rounded-full px-2.5 py-2.5 text-center text-[11px] font-extrabold uppercase"
        >
          {t(lang, 'book')}
        </button>
      </nav>

      {/* Floating 24/7 Strict-Guardrail AI Chat Concierge */}
      {enabledModules.chat && (
        <AiConciergeWidget
          lang={lang}
          niche={niche.id}
          market={market.id}
          brandName={brandName}
          operatorId={operatorId}
          lockedItemIds={lockedItemIds}
          messages={aiMessages}
          onMessagesChange={setAiMessages}
        />
      )}

      {/* Live Voice AI & 15-Second Phone Callback Modal */}
      {enabledModules.voice && showVoiceModal && flagship && (
        <VoiceConciergeModal
          lang={lang}
          niche={niche.id}
          market={market.id}
          brandName={brandName}
          phonePlaceholder={market.phonePlaceholder}
          flagshipName={flagship.name}
          currency={flagship.currency}
          totalCents={flagship.basePriceCents}
          depositCents={Math.round(flagship.basePriceCents * 0.2)}
          items={items}
          durations={niche.durations}
          unitLabel={niche.unitLabel[lang]}
          operatorId={operatorId}
          lockedItemIds={lockedItemIds}
          messages={aiMessages}
          onMessagesChange={setAiMessages}
          onReserveNow={() =>
            setSelectedBooking({ item: flagship, variantId: flagshipChosenVariant })
          }
          onClose={() => setShowVoiceModal(false)}
        />
      )}

      {/* 2-Step Booking + 15-Min Hold + Payment Link + Receipt Upload + WhatsApp+AI Export Modal */}
      {selectedBooking && (
        <BookingModal
          item={selectedBooking.item}
          initialVariantId={selectedBooking.variantId}
          lockedVariantKeys={lockedVariantKeys}
          lang={lang}
          brandName={brandName}
          operatorWhatsApp={waDigits}
          operatorId={operatorId}
          paymentLinkUrl={paymentLinkUrl}
          usdtWallet={enabledModules.crypto ? usdtWallet : null}
          usdtBep20Wallet={enabledModules.crypto ? usdtBep20Wallet : null}
          telegramBotUsername={telegramBotUsername}
          onlinePayments={onlinePayments}
          market={market}
          niche={niche}
          aiChatHistory={aiMessages}
          onClose={() => setSelectedBooking(null)}
          onSlotLocked={handleSlotLocked}
        />
      )}

      {/* Hidden Private Agency Generator (ONLY opens via ?setup=1) */}
      {showSetup && <SetupGeneratorModal onClose={() => setShowSetup(false)} />}
    </main>
  )
}
