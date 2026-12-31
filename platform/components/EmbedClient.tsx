'use client'

import { useState } from 'react'
import { MessageSquareText, Mic, Send, Sparkles } from 'lucide-react'
import type { CatalogItemView, MarketConfig, NicheConfig } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { t, type Lang } from '@/lib/i18n-ui'
import { loadSandboxState } from '@/lib/sandbox-store'
import BookingModal, { type ChatHistoryEntry } from './BookingModal'
import VoiceConciergeModal from './VoiceConciergeModal'

export type EmbedMode = 'booking' | 'voice' | 'chat' | 'catalog'

interface EmbedClientProps {
  initialMode: EmbedMode
  initialItemId?: string | null
  lang: Lang
  brandName: string
  operatorWhatsApp: string
  operatorId?: string
  paymentLinkUrl?: string | null
  usdtWallet?: string | null
  usdtBep20Wallet?: string | null
  telegramBotUsername?: string | null
  onlinePayments?: { stripeEnabled: boolean; ziinaEnabled: boolean }
  enabledModules: { booking: boolean; chat: boolean; voice: boolean; crypto: boolean }
  market: MarketConfig
  niche: NicheConfig
  items: CatalogItemView[]
}

function formatMoney(amountCents: number, currency: string): string {
  const div = getCurrencyDivisor(currency)
  return `${(amountCents / div).toLocaleString('en-US', {
    maximumFractionDigits: div === 1000 ? 2 : 0,
  })} ${currency}`
}

export default function EmbedClient({
  initialMode,
  initialItemId,
  lang,
  brandName,
  operatorWhatsApp,
  operatorId,
  paymentLinkUrl,
  usdtWallet,
  usdtBep20Wallet,
  telegramBotUsername,
  onlinePayments,
  enabledModules,
  market,
  niche,
  items,
}: EmbedClientProps) {
  const [mode, setMode] = useState<EmbedMode>(initialMode)
  const [selectedItemId, setSelectedItemId] = useState<string>(
    (initialItemId && items.some((i) => i.id === initialItemId) ? initialItemId : items[0]?.id) || ''
  )
  const [lockedVariantKeys, setLockedVariantKeys] = useState<
    Record<string, { state: 'locked' | 'hold'; refCode: string }>
  >({})
  const [messages, setMessages] = useState<ChatHistoryEntry[]>([
    { role: 'assistant', text: t(lang, 'aiGreeting') },
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [sessionId] = useState(() => `emb_${Math.random().toString(36).slice(2, 10)}`)

  const activeItem = items.find((i) => i.id === selectedItemId) || items[0]
  const lockedItemIds = items.flatMap((it) =>
    it.variants
      .filter((v) => v.status !== 'available' || Boolean(lockedVariantKeys[`${it.id}:${v.id}`]))
      .map((v) => `${it.id}:${v.id}`)
  )

  function notifyClose() {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'CONCIERGE_CLOSE' }, '*')
    }
  }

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

  async function sendEmbeddedChat(query: string) {
    const clean = query.trim()
    if (!clean || chatLoading) return
    const nextHistory: ChatHistoryEntry[] = [...messages, { role: 'user', text: clean }]
    setMessages(nextHistory)
    setChatInput('')
    setChatLoading(true)
    try {
      const sb = loadSandboxState()
      const onUpsells = (sb.upsellsByNiche[niche.id] || [])
        .filter((u) => u.enabled)
        .map((u) => `${u.label[lang]} (${u.priceLabel})`)
        .join(', ')
      const customRules = (sb.knowledgeRules || [])
        .map((r) => r.body[lang] || r.body.en)
        .join(' | ')

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          lang,
          operatorId,
          brandName,
          niche: niche.id,
          market: market.id,
          sessionId,
          lockedItemIds,
          allowedUpsells: onUpsells || undefined,
          customRules: customRules || undefined,
          history: nextHistory.slice(-10),
        }),
      })
      const json = await res.json().catch(() => null)
      const reply = json?.data?.reply || t(lang, 'aiFallback')
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }])
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', text: t(lang, 'aiFallback') }])
    } finally {
      setChatLoading(false)
    }
  }

  if (!activeItem) {
    return <main className="p-6 text-center text-xs opacity-70">No active fleet configured.</main>
  }

  const flagshipDur = niche.durations[0]?.mult || 1
  const flagshipTotal = Math.round(activeItem.basePriceCents * flagshipDur * (1 + activeItem.vatRate))
  const flagshipDeposit = Math.round(flagshipTotal * 0.2)

  return (
    <main data-niche={niche.id} className="min-h-screen bg-[var(--background)] p-3 sm:p-4">
      {/* Compact Mode Switcher Tabs for Embedded Widget */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 pe-12">
        <div className="min-w-0">
          <p className="truncate font-serif-display text-sm font-bold tracking-wide">{brandName}</p>
          <p className="text-[10px] opacity-65">
            {market.city[lang]} · {t(lang, 'liveDeskOnline')}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          {enabledModules.booking && (
            <button
              type="button"
              onClick={() => setMode('booking')}
              className={
                'rounded-full px-3 py-1 transition ' +
                (mode === 'booking'
                  ? 'btn-gold-luxury'
                  : 'border border-[var(--border)] opacity-75 hover:opacity-100')
              }
            >
              {t(lang, 'book')}
            </button>
          )}
          {enabledModules.voice && (
            <button
              type="button"
              onClick={() => setMode('voice')}
              className={
                'inline-flex items-center gap-1 rounded-full px-3 py-1 transition ' +
                (mode === 'voice'
                  ? 'btn-gold-luxury'
                  : 'border border-[var(--border)] opacity-75 hover:opacity-100')
              }
            >
              <Mic size={12} />
              <span>{t(lang, 'voiceShortBtn')}</span>
            </button>
          )}
          {enabledModules.chat && (
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={
                'inline-flex items-center gap-1 rounded-full px-3 py-1 transition ' +
                (mode === 'chat'
                  ? 'btn-gold-luxury'
                  : 'border border-[var(--border)] opacity-75 hover:opacity-100')
              }
            >
              <MessageSquareText size={12} />
              <span>AI</span>
            </button>
          )}
        </div>
      </div>

      {/* Item Selector Pills (when switching between fleet models inside widget) */}
      {(mode === 'booking' || mode === 'catalog') && items.length > 1 && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => {
                setSelectedItemId(it.id)
                setMode('booking')
              }}
              className={
                'shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ' +
                (it.id === activeItem.id
                  ? 'border-[var(--ring)] bg-[var(--ring)]/15 text-[var(--foreground)]'
                  : 'border-[var(--border)] bg-[var(--card)] opacity-80 hover:border-[var(--ring)]')
              }
            >
              {it.name} · <bdi dir="ltr">{formatMoney(it.basePriceCents, it.currency)}</bdi>
            </button>
          ))}
        </div>
      )}

      {/* MODE 1: EMBEDDED CATALOG GRID (for inline iframe sections on client sites) */}
      {mode === 'catalog' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((it) => (
            <article key={it.id} className="luxury-card flex flex-col justify-between overflow-hidden p-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ring)]">
                  {it.tag[lang]}
                </p>
                <h3 className="font-serif-display mt-0.5 text-xl font-semibold">{it.name}</h3>
                <p className="mt-1 text-xs opacity-75">{it.specs[lang]}</p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="text-base font-extrabold">
                  <bdi dir="ltr">{formatMoney(it.basePriceCents, it.currency)}</bdi>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedItemId(it.id)
                    setMode('booking')
                  }}
                  className="btn-gold-luxury rounded-full px-4 py-2 text-[11px] font-extrabold uppercase"
                >
                  {t(lang, 'book')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* MODE 2: EMBEDDED AI CHAT CONCIERGE */}
      {mode === 'chat' && (
        <div className="luxury-card flex h-[74vh] flex-col justify-between overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ring)]">
              <Sparkles size={13} />
              <span>{t(lang, 'aiTitle')}</span>
            </p>
          </div>
          <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs leading-relaxed">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={
                  m.role === 'user'
                    ? 'ms-auto max-w-[85%] rounded-2xl bg-[var(--accent)] px-3.5 py-2.5 font-medium text-[var(--accent-foreground)]'
                    : 'me-auto max-w-[90%] rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2.5'
                }
              >
                {m.text}
              </div>
            ))}
            {chatLoading && (
              <div className="me-auto inline-block rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2 opacity-70">
                •••
              </div>
            )}
          </div>
          <div className="space-y-2 border-t border-[var(--border)] p-3">
            <div className="flex flex-wrap gap-1.5">
              {[t(lang, 'aiQuick1'), t(lang, 'aiQuick2'), t(lang, 'aiQuick3')].map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => sendEmbeddedChat(q)}
                  className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ring)]"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendEmbeddedChat(chatInput)
              }}
              className="flex items-center gap-2"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t(lang, 'aiPlaceholder')}
                className="w-full py-2 text-xs"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="btn-gold-luxury rounded-full p-2.5 disabled:opacity-50"
              >
                <Send size={14} />
              </button>
            </form>
            {enabledModules.booking && (
              <button
                type="button"
                onClick={() => setMode('booking')}
                className="btn-gold-luxury w-full rounded-full py-2.5 text-xs font-extrabold uppercase tracking-wider"
              >
                {t(lang, 'book')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODE 3: EMBEDDED LIVE BOOKING & 20% SLOT LOCK */}
      {mode === 'booking' && (
        <BookingModal
          item={activeItem}
          lockedVariantKeys={lockedVariantKeys}
          lang={lang}
          brandName={brandName}
          operatorWhatsApp={operatorWhatsApp}
          operatorId={operatorId}
          paymentLinkUrl={paymentLinkUrl}
          usdtWallet={enabledModules.crypto ? usdtWallet : null}
          usdtBep20Wallet={enabledModules.crypto ? usdtBep20Wallet : null}
          telegramBotUsername={telegramBotUsername}
          onlinePayments={onlinePayments}
          market={market}
          niche={niche}
          aiChatHistory={messages}
          onClose={notifyClose}
          onSlotLocked={handleSlotLocked}
        />
      )}

      {/* MODE 4: EMBEDDED LIVE WEBRTC VOICE & 15s CALLBACK AI */}
      {mode === 'voice' && (
        <VoiceConciergeModal
          lang={lang}
          niche={niche.id}
          market={market.id}
          brandName={brandName}
          phonePlaceholder={market.phonePlaceholder}
          flagshipName={activeItem.name}
          currency={activeItem.currency}
          totalCents={flagshipTotal}
          depositCents={flagshipDeposit}
          items={items}
          durations={niche.durations}
          unitLabel={niche.unitLabel[lang]}
          operatorId={operatorId}
          lockedItemIds={lockedItemIds}
          messages={messages}
          onMessagesChange={setMessages}
          onReserveNow={() => setMode('booking')}
          onClose={() => (enabledModules.booking ? setMode('booking') : notifyClose())}
        />
      )}
    </main>
  )
}
