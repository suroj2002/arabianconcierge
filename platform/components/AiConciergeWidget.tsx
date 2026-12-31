'use client'

import { useEffect, useRef, useState } from 'react'
import { MessageSquareText, Send, Sparkles, X } from 'lucide-react'
import type { MarketId, NicheId } from '@/lib/types/database'
import type { ChatHistoryEntry } from './BookingModal'
import { t, type Lang } from '@/lib/i18n-ui'
import { loadSandboxState } from '@/lib/sandbox-store'
import { trackTrialStep } from '@/lib/trial-client'

interface AiConciergeWidgetProps {
  lang: Lang
  niche: NicheId
  market: MarketId
  brandName: string
  operatorId?: string
  lockedItemIds: string[]
  messages: ChatHistoryEntry[]
  onMessagesChange: (updater: (prev: ChatHistoryEntry[]) => ChatHistoryEntry[]) => void
}

export default function AiConciergeWidget({
  lang,
  niche,
  market,
  brandName,
  operatorId,
  lockedItemIds,
  messages,
  onMessagesChange,
}: AiConciergeWidgetProps) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  // Mobile: hide the floating pill while the flagship hero card is on screen,
  // otherwise it covers that card's primary CTA. Chat panel (open) is never hidden.
  const [heroVisible, setHeroVisible] = useState(false)
  const [sessionId] = useState(() => `sess_${Math.random().toString(36).slice(2, 11)}`)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, open])

  useEffect(() => {
    const target = document.getElementById('flagship-card')
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => setHeroVisible(entries[0]?.isIntersecting ?? false),
      { threshold: 0.12 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  async function sendQuery(textToSend: string, e?: React.MouseEvent | React.FormEvent) {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    const clean = textToSend.trim()
    if (!clean || loading) return

    const recentHistory = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 600),
    }))
    setInput('')
    trackTrialStep('ai_chat_sent', { detail: clean.slice(0, 60), lang })
    onMessagesChange((prev) => [...prev, { role: 'user', text: clean }])
    setLoading(true)

    try {
      const sb = loadSandboxState()
      const enabledUpsells = (sb.upsellsByNiche[niche] || [])
        .filter((u) => u.enabled)
        .map((u) => `${u.name[lang]} (${u.priceLabel})`)
        .join('; ')
      const customRules = sb.knowledgeRules
        .slice(0, 6)
        .map((r) => `${r.title[lang]}: ${r.body[lang]}`)
        .join(' | ')

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean.slice(0, 280),
          lang,
          operatorId,
          brandName,
          niche,
          market,
          sessionId,
          lockedItemIds,
          allowedUpsells: enabledUpsells || 'none',
          customRules: customRules.slice(0, 1150) || undefined,
          history: recentHistory,
        }),
      })
      const json = await res.json().catch(() => null)
      const reply = json?.data?.reply || json?.error || t(lang, 'aiFallback')
      onMessagesChange((prev) => [...prev, { role: 'assistant', text: reply }])
    } catch {
      onMessagesChange((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: t(lang, 'aiNetErr'),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const quickQueries = [t(lang, 'aiQuick1'), t(lang, 'aiQuick2'), t(lang, 'aiQuick3')]

  return (
    <div
      className={`fixed bottom-24 end-3 z-40 transition-all duration-300 md:bottom-6 md:end-4 ${
        heroVisible && !open ? 'pointer-events-none translate-y-3 opacity-0 md:pointer-events-auto md:translate-y-0 md:opacity-100' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {open ? (
        <div
          className="luxury-modal flex w-[min(92vw,370px)] flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--muted)] px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[var(--ring)]" />
              <div>
                <p className="text-xs font-bold">{t(lang, 'aiTitle')}</p>
                <p className="text-[10px] opacity-70">
                  {brandName} · {t(lang, 'aiSub')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setOpen(false)
              }}
              aria-label={t(lang, 'close')}
              className="rounded-full border border-[var(--border)] p-1.5"
            >
              <X size={14} />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="max-h-72 min-h-[210px] space-y-2.5 overflow-y-auto p-3.5 text-xs leading-relaxed"
          >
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
            {loading && (
              <div className="me-auto inline-block rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-3.5 py-2 opacity-70">
                •••
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-[var(--border)] px-3 pt-2.5">
            {quickQueries.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={(e) => sendQuery(q, e)}
                className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-[11px] font-medium transition hover:border-[var(--ring)] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => sendQuery(input, e)} className="flex items-center gap-2 p-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(lang, 'aiPlaceholder')}
              maxLength={260}
              className="w-full py-2 text-xs"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={t(lang, 'aiSend')}
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--accent)] p-2.5 text-[var(--accent-foreground)] disabled:opacity-50"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            trackTrialStep('ai_chat_open', { detail: niche, lang })
            setOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--ring)] bg-[var(--card)] px-3 py-3 text-xs font-bold shadow-xl transition hover:scale-[1.02] md:px-4 md:py-2.5"
          aria-label={t(lang, 'aiButton')}
        >
          <MessageSquareText size={17} className="shrink-0 text-[var(--ring)]" />
          <span className="hidden sm:inline">{t(lang, 'aiButton')}</span>
        </button>
      )}
    </div>
  )
}
