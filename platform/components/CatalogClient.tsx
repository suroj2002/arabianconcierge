'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { CatalogItemView, MarketConfig, NicheConfig } from '@/lib/catalog-fallback'
import type { MarketId, NicheId } from '@/lib/types/database'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { t, type Lang } from '@/lib/i18n-ui'
import LanguageSwitch from './LanguageSwitch'
import ThemeToggle from './ThemeToggle'
import BookingModal, { type ChatHistoryEntry } from './BookingModal'
import AiConciergeWidget from './AiConciergeWidget'
import SetupGeneratorModal from './SetupGeneratorModal'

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
  /** Server-detected online gateway availability (no keys exposed). Drives the card/Ziina option in BookingModal. */
  onlinePayments?: { stripeEnabled: boolean; ziinaEnabled: boolean }
  isBespokeBrandView: boolean
  /** True when rendering fallback demo fleet (no DB operator items). UI must label it as demo and must not show fake ratings/claims. */
  isDemoCatalog?: boolean
  showSetupInitial: boolean
  market: MarketConfig
  niche: NicheConfig
  items: CatalogItemView[]
}

const NICHE_PILLS: Array<{ id: NicheId; label: Record<Lang, string> }> = [
  { id: 'yacht', label: { en: 'Yachts', ru: 'Яхты', ar: 'اليخوت' } },
  { id: 'chauffeur', label: { en: 'Chauffeur', ru: 'Водитель VIP', ar: 'سائق خاص' } },
  { id: 'rental', label: { en: 'Supercars', ru: 'Суперкары', ar: 'سيارات خارقة' } },
  { id: 'stays', label: { en: 'Villas', ru: 'Виллы', ar: 'فلل خاصة' } },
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
  const [showSetup, setShowSetup] = useState(showSetupInitial)

  // Track locks per itemId:variantId so locking Black still keeps Red & Yellow open!
  const [lockedVariantKeys, setLockedVariantKeys] = useState<
    Record<string, { state: 'locked' | 'hold'; refCode: string }>
  >({})

  // Track which color/unit chip is highlighted on each card
  const [cardVariantChoice, setCardVariantChoice] = useState<Record<string, string>>({})

  // Shared AI Concierge chat history so it attaches automatically to WhatsApp + Telegram on booking!
  const [aiMessages, setAiMessages] = useState<ChatHistoryEntry[]>([
    { role: 'assistant', text: t(lang, 'aiGreeting') },
  ])

  useEffect(() => {
    setAiMessages([{ role: 'assistant', text: t(lang, 'aiGreeting') }])
  }, [lang, niche.id, market.id])

  const waDigits = operatorWhatsApp.replace(/\D/g, '') || market.defaultWhatsApp
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    `${t(lang, 'waHelloPrefix')} ${brandName}! ${t(lang, 'waHelloSuffix')} ${market.city[lang]}.`
  )}`

  const getOpenVariants = (item: CatalogItemView) =>
    item.variants.filter(
      (v) => v.status === 'available' && !lockedVariantKeys[`${item.id}:${v.id}`]
    )

  const flagship = items.find((i) => getOpenVariants(i).length > 0) || items[0]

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

  return (
    <main className="min-h-screen pb-28 md:pb-12">
      {/* Clean Sticky Header */}
      <header className="sticky top-3 z-30 mx-3 flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/90 px-4 py-2.5 backdrop-blur-xl sm:mx-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-serif-display text-[12px] font-bold tracking-[0.04em] [unicode-bidi:plaintext] sm:text-base sm:tracking-[0.12em]">
              {brandName}
            </span>
            {isDemoCatalog && (
              <span className="hidden shrink-0 rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300 sm:inline-flex">
                {t(lang, 'demoBadge')}
              </span>
            )}
          </div>
          <div className="truncate text-[10px] font-medium uppercase tracking-wider opacity-65">
            {market.city[lang]} · {market.country[lang]}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </header>

      {/* Subtle Vertical & City Explorer ONLY on unbranded root portal */}
      {!isBespokeBrandView && (
        <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {NICHE_PILLS.map((np) => (
              <Link
                key={np.id}
                href={`/${np.id}?market=${market.id}&lang=${lang}`}
                className={
                  'rounded-full border px-3 py-1 text-xs font-semibold transition ' +
                  (np.id === niche.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'border-[var(--border)] bg-[var(--card)] opacity-75 hover:opacity-100')
                }
              >
                {np.label[lang]}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {MARKET_PILLS.map((mp) => (
              <Link
                key={mp.id}
                href={`/${niche.id}?market=${mp.id}&lang=${lang}`}
                className={
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition ' +
                  (mp.id === market.id
                    ? 'bg-[var(--muted)] text-[var(--ring)] underline underline-offset-4'
                    : 'opacity-65 hover:opacity-100')
                }
              >
                {mp.label[lang]}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Editorial Split Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-8 pt-8 sm:px-6 lg:grid-cols-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ring)] rtl:tracking-normal">
            {market.hub[niche.id][lang]} · {niche.badge[lang]}
          </p>
          <h1 className="font-serif-display mt-3 text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-[3.4rem]">
            {niche.title[lang]}
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed opacity-80 sm:text-base">
            {niche.subtitle[lang]}
          </p>

          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            {isDemoCatalog ? (
              <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-200">
                {t(lang, 'demoBadge')}
              </span>
            ) : (
              <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-medium">
                {t(lang, 'proofVerified')}
              </span>
            )}
            <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-medium">
              {t(lang, 'proofInstant')}
            </span>
          </div>

          {flagship && (
            <div id="flagship-card" className="luxury-card mt-6">
              {/* Mobile-only flagship photo at TOP of the first card */}
              <div className="relative lg:hidden">
                <img
                  src={flagship.image || '/images/yacht-hero.webp'}
                  alt={flagship.name || brandName}
                  className="h-56 w-full object-cover"
                />
                <span className="absolute end-3 top-3 rounded-full bg-emerald-950/90 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  {getOpenVariants(flagship).length > 0
                    ? `${getOpenVariants(flagship).length}/${flagship.variants.length} · ${t(lang, 'availableNow')}`
                    : t(lang, 'reservedSlot')}
                </span>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
                    {flagship.tag[lang]}
                  </span>
                  <span className="text-[11px] font-semibold opacity-70">
                    {flagship.capacityLabel[lang]}
                  </span>
                </div>
                <h2 className="font-serif-display mt-1 text-2xl font-semibold">{flagship.name}</h2>
                <p className="mt-1 text-2xl font-bold">
                  <bdi dir="ltr">{formatCardPrice(flagship.basePriceCents, flagship.currency)}</bdi>{' '}
                  <span className="text-xs font-normal opacity-65">
                    (<bdi dir="ltr">~${flagship.baseUsd.toLocaleString()}</bdi>) {niche.unitLabel[lang]}
                  </span>
                </p>
                <p className="mt-1.5 text-xs opacity-75">{flagship.specs[lang]}</p>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking({ item: flagship })}
                    className="rounded-full bg-[var(--accent)] px-4 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95"
                  >
                    {t(lang, 'bookThis')}
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-[var(--border)] px-4 py-3.5 text-center text-xs font-bold transition hover:border-[var(--ring)]"
                  >
                    {t(lang, 'askWa')}
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Mobile-only airport & payment badges */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] opacity-70 lg:hidden">
            <span>
              <bdi dir="ltr">{market.airport}</bdi> · {t(lang, 'vipDesk')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {market.payBadges.map((b) => (
                <span
                  key={b}
                  className="rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 font-medium"
                >
                  <bdi dir="ltr">{b}</bdi>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop-only large editorial hero image */}
        <div className="relative hidden lg:block">
          <img
            src={flagship?.image || '/images/yacht-hero.webp'}
            alt={flagship?.name || brandName}
            className="h-[510px] w-full rounded-[1.5rem] object-cover shadow-2xl"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] opacity-70">
            <span>
              <bdi dir="ltr">{market.airport}</bdi> · {t(lang, 'vipDesk')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {market.payBadges.map((b) => (
                <span
                  key={b}
                  className="rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 font-medium"
                >
                  <bdi dir="ltr">{b}</bdi>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Verified Fleet & Per-Color/Unit Live Availability Grid */}
      <section id="collection" className="mx-auto max-w-6xl scroll-mt-28 px-4 pb-12 pt-4 sm:px-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ring)] rtl:tracking-normal">
          {t(lang, 'collection')}
        </p>
        <h2 className="font-serif-display mt-1.5 text-3xl font-semibold sm:text-4xl">
          {t(lang, 'collectionTitle')}
        </h2>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                      className="h-48 w-full object-cover transition duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    {allBooked ? (
                      <span className="absolute end-3 top-3 rounded-full bg-neutral-900/90 px-3 py-1 text-[11px] font-bold text-amber-200">
                        {t(lang, 'reservedSlot')}
                      </span>
                    ) : (
                      <span className="absolute end-3 top-3 rounded-full bg-emerald-950/90 px-3 py-1 text-[11px] font-bold text-emerald-300">
                        <bdi dir="ltr">
                          {openVariants.length}/{item.variants.length}
                        </bdi>{' '}
                        · {t(lang, 'availableNow')}
                      </span>
                    )}
                  </div>

                  <div className="p-5 pb-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ring)]">
                      <span className="truncate">{item.tag[lang]}</span>
                    </div>
                    <h3 className="font-serif-display mt-1 text-xl font-semibold leading-snug">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs opacity-75">{item.capacityLabel[lang]}</p>
                    <p className="mt-1.5 text-xs leading-relaxed opacity-70">{item.specs[lang]}</p>

                    {/* Per-Color / Per-Unit Live Availability Chips */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.variants.map((v) => {
                        const lockInfo = lockedVariantKeys[`${item.id}:${v.id}`]
                        const open = v.status === 'available' && !lockInfo
                        const isSelected = activeVariantId === v.id
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={!open}
                            onClick={() =>
                              setCardVariantChoice((prev) => ({ ...prev, [item.id]: v.id }))
                            }
                            title={
                              open
                                ? `${v.label[lang]} — ${t(lang, 'availableShort')}`
                                : `${v.label[lang]} — ${t(lang, 'bookedShort')}`
                            }
                            className={
                              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ' +
                              (!open
                                ? 'cursor-not-allowed border-[var(--border)] opacity-45 line-through'
                                : isSelected
                                ? 'border-[var(--ring)] bg-[var(--muted)] text-[var(--foreground)]'
                                : 'border-[var(--border)] opacity-80 hover:border-[var(--ring)]')
                            }
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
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
                  <div className="border-t border-[var(--border)] pt-3">
                    <p className="text-lg font-bold">
                      <bdi dir="ltr">{formatCardPrice(item.basePriceCents, item.currency)}</bdi>{' '}
                      <span className="text-xs font-normal opacity-60">
                        (<bdi dir="ltr">~${item.baseUsd.toLocaleString()}</bdi>) {niche.unitLabel[lang]}
                      </span>
                    </p>
                  </div>

                  {allBooked ? (
                    <div className="mt-3 rounded-full border border-[var(--border)] bg-[var(--muted)] py-2.5 text-center text-xs font-semibold opacity-75">
                      {item.nextFreeLabel?.[lang]
                        ? `${t(lang, 'nextFree')} ${item.nextFreeLabel[lang]}`
                        : t(lang, 'reservedSlot')}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBooking({ item, variantId: activeVariantId })
                      }
                      className="mt-3 w-full rounded-full bg-[var(--accent)] py-3 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95"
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
      <footer className="mx-auto max-w-6xl border-t border-[var(--border)] px-4 pb-8 pt-6 text-xs opacity-70 sm:px-6 md:pe-44">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-semibold">{brandName}</span> · {market.city[lang]},{' '}
            {market.country[lang]} ·{' '}
            <a href={`tel:+${waDigits}`} className="underline">
              <bdi dir="ltr">+{waDigits}</bdi>
            </a>
          </div>
          <div>{t(lang, 'footerRights')}</div>
        </div>
        {isDemoCatalog && <p className="mt-3 text-[11px] opacity-60">{t(lang, 'demoNote')}</p>}
      </footer>

      {/* Mobile Sticky Conversion Bar */}
      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-3 gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)]/95 p-1.5 shadow-xl backdrop-blur-xl md:hidden">
        <a
          href={`tel:+${waDigits}`}
          className="truncate rounded-full px-2 py-2.5 text-center text-[11px] font-bold"
        >
          {t(lang, 'call')}
        </a>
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
          onClick={() => flagship && setSelectedBooking({ item: flagship })}
          className="truncate rounded-full bg-[var(--accent)] px-2.5 py-2.5 text-center text-[11px] font-bold uppercase text-[var(--accent-foreground)]"
        >
          {t(lang, 'book')}
        </button>
      </nav>

      {/* Floating 24/7 Strict-Guardrail AI Concierge */}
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
          usdtWallet={usdtWallet}
          usdtBep20Wallet={usdtBep20Wallet}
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
