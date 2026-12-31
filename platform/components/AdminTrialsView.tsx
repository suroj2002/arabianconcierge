'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Plus,
  RefreshCw,
  ShieldBan,
  Trash2,
} from 'lucide-react'
import type { TrialLinkView } from '@/lib/trial-links-store'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

interface AdminTrialsViewProps {
  lang: Lang
  onNotify?: (msg: string) => void
}

const STEP_LABELS: Record<string, Record<Lang, string>> = {
  opened: { en: 'Opened site', ru: 'Открыл сайт', ar: 'فتح الموقع' },
  catalog_variant: { en: 'Checked colors/fleet', ru: 'Смотрел каталог/цвета', ar: 'تصفح الأسطول والألوان' },
  ai_chat_open: { en: 'Opened AI chat', ru: 'Открыл AI-чат', ar: 'فتح محادثة AI' },
  ai_chat_sent: { en: 'Sent AI question', ru: 'Задал вопрос AI', ar: 'أرسل سؤالاً للـ AI' },
  voice_open: { en: 'Opened Voice AI', ru: 'Открыл Voice AI', ar: 'فتح الصوت الذكي' },
  voice_call: { en: 'Spoke on Voice AI', ru: 'Говорил с Voice AI', ar: 'تحدث مع Voice AI' },
  booking_open: { en: 'Opened Booking', ru: 'Открыл бронь', ar: 'فتح نافذة الحجز' },
  booking_payment: { en: 'Reached Payment', ru: 'Дошёл до оплаты', ar: 'وصل إلى الدفع' },
  sandbox_admin: { en: 'Tested Admin Panel', ru: 'Открыл тест-админку', ar: 'جرّب لوحة الإدارة' },
}

const STATUS_META: Record<
  TrialLinkView['derived_status'],
  { label: Record<Lang, string>; cls: string }
> = {
  not_opened: {
    label: { en: 'Not opened yet', ru: 'Ещё не открыл', ar: 'لم يفتح الرابط' },
    cls: 'bg-slate-500/15 text-slate-700',
  },
  live_now: {
    label: { en: 'Live on site', ru: 'Сейчас на сайте', ar: 'يتصفح الآن' },
    cls: 'bg-emerald-500/15 text-emerald-700',
  },
  stopped: {
    label: { en: 'Stopped testing', ru: 'Остановился', ar: 'توقف عن التجربة' },
    cls: 'bg-amber-500/15 text-amber-800',
  },
  exhausted: {
    label: { en: '3 min used (0 left)', ru: '3 мин исчерпаны (0)', ar: 'انتهت الـ 3 دقائق (0)' },
    cls: 'bg-rose-500/15 text-rose-700',
  },
  revoked: {
    label: { en: 'Revoked', ru: 'Отключена', ar: 'موقوف' },
    cls: 'bg-neutral-500/20 text-neutral-600',
  },
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

function fmtAgo(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function AdminTrialsView({ lang, onNotify }: AdminTrialsViewProps) {
  const [trials, setTrials] = useState<TrialLinkView[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [form, setForm] = useState({
    brand_name: '',
    niche: 'yacht' as NicheId,
    market: 'dubai' as MarketId,
    whatsapp: '',
    lang: 'en' as Lang,
  })

  const loadTrials = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/trials', { cache: 'no-store' })
      const json = await res.json().catch(() => null)
      if (res.ok && Array.isArray(json?.data?.trials)) {
        setTrials(json.data.trials)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTrials()
  }, [loadTrials])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.brand_name.trim()) return
    setCreating(true)
    try {
      const res = await fetch('/api/admin/trials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...form }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.data?.trials) {
        setTrials(json.data.trials)
        const created = json.data.created as TrialLinkView | undefined
        if (created) {
          const origin = typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
          const fullUrl = `${origin}${created.share_path}`
          navigator.clipboard?.writeText(fullUrl).catch(() => {})
          setCopiedId(created.id)
          setTimeout(() => setCopiedId(null), 2200)
          onNotify?.(
            lang === 'ru'
              ? `Ссылка (3 мин) создана и скопирована: ${created.brand_name}`
              : lang === 'ar'
              ? `تم إنشاء ونسخ رابط التجربة (3 دقائق): ${created.brand_name}`
              : `3-min trial link created & copied: ${created.brand_name}`
          )
        }
        setForm({ ...form, brand_name: '', whatsapp: '' })
      }
    } finally {
      setCreating(false)
    }
  }

  async function handleAction(id: string, action: 'grant_3min' | 'revoke' | 'restore' | 'delete') {
    const res = await fetch('/api/admin/trials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, id }),
    })
    const json = await res.json().catch(() => null)
    if (res.ok && Array.isArray(json?.data?.trials)) {
      setTrials(json.data.trials)
      onNotify?.(
        action === 'grant_3min'
          ? '+3:00 added'
          : action === 'revoke'
          ? 'Trial link revoked'
          : action === 'restore'
          ? 'Trial link restored'
          : 'Trial link deleted'
      )
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
  const openedCount = trials.filter((t) => Boolean(t.first_opened_at)).length
  const liveCount = trials.filter((t) => t.derived_status === 'live_now').length
  const exhaustedCount = trials.filter((t) => t.derived_status === 'exhausted').length

  return (
    <section className="mt-6 space-y-5">
      {/* Create Signed 3-Minute Trial Link */}
      <form onSubmit={handleCreate} className="luxury-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-display flex items-center gap-2 text-2xl font-semibold">
              <Link2 size={19} className="text-[var(--ring)]" />
              <span>
                {lang === 'ru'
                  ? 'Ссылки для брокеров (строго 3 минуты Voice AI)'
                  : lang === 'ar'
                  ? 'روابط التجربة للوسطاء (3 دقائق Voice AI فقط)'
                  : 'Broker Trial Links (Strict 3-Min Voice AI)'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs opacity-70">
              {lang === 'ru'
                ? 'Каждая ссылка имеет подпись, ровно 3 минуты голоса и полное отслеживание шагов.'
                : lang === 'ar'
                ? 'كل رابط موقّع برمجياً مع 3 دقائق صوتية فقط وتتبع كامل للخطوات.'
                : 'Each signed link grants exactly 3:00 Voice AI minutes and tracks every step the broker tests.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadTrials}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)]/60 px-3.5 py-2 text-xs font-bold hover:border-[var(--ring)]"
          >
            <RefreshCw size={13} />
            <span>{lang === 'ru' ? 'Обновить' : lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-6">
          <input
            required
            placeholder={lang === 'ru' ? 'Название брокера (напр. Royal Marina)' : lang === 'ar' ? 'اسم الشركة (مثال: Royal Marina)' : 'Broker Brand (e.g. Royal Marina)'}
            value={form.brand_name}
            onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
            className="sm:col-span-2"
          />
          <select
            value={form.niche}
            onChange={(e) => setForm({ ...form, niche: e.target.value as NicheId })}
          >
            <option value="yacht">Yachts</option>
            <option value="rental">Supercars</option>
            <option value="chauffeur">Chauffeur VIP</option>
            <option value="stays">Villas & Stays</option>
          </select>
          <select
            value={form.market}
            onChange={(e) => setForm({ ...form, market: e.target.value as MarketId })}
          >
            <option value="dubai">Dubai (AED)</option>
            <option value="riyadh">Riyadh (SAR)</option>
            <option value="jeddah">Jeddah (SAR)</option>
            <option value="doha">Doha (QAR)</option>
            <option value="muscat">Muscat (OMR)</option>
          </select>
          <input
            dir="ltr"
            placeholder="WhatsApp (+971...)"
            value={form.whatsapp}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            className="text-left"
          />
          <button
            type="submit"
            disabled={creating}
            className="btn-gold-luxury inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-extrabold disabled:opacity-50"
          >
            <Plus size={14} />
            <span>{creating ? '...' : lang === 'ru' ? 'Создать (3 мин)' : lang === 'ar' ? 'إنشاء (3 د)' : 'Create 3-Min Link'}</span>
          </button>
        </div>
      </form>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: lang === 'ru' ? 'Всего ссылок' : lang === 'ar' ? 'إجمالي الروابط' : 'Total Links', val: trials.length },
          { label: lang === 'ru' ? 'Открыли сайт' : lang === 'ar' ? 'فتحوا الرابط' : 'Opened', val: openedCount },
          { label: lang === 'ru' ? 'Сейчас на сайте' : lang === 'ar' ? 'يتصفح الآن' : 'Live Now', val: liveCount },
          { label: lang === 'ru' ? '3 мин закончились' : lang === 'ar' ? 'انتهت 3 دقائق' : 'Exhausted (0)', val: exhaustedCount },
        ].map((kpi) => (
          <div key={kpi.label} className="luxury-card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">{kpi.label}</p>
            <p className="mt-1 text-2xl font-extrabold">{kpi.val}</p>
          </div>
        ))}
      </div>

      {/* Tracked Trial Links Table / Cards */}
      {loading ? (
        <p className="py-8 text-center text-xs opacity-65">…</p>
      ) : trials.length === 0 ? (
        <div className="luxury-card py-10 text-center text-xs opacity-70">
          {lang === 'ru'
            ? 'Созданных пробных ссылок пока нет.'
            : lang === 'ar'
            ? 'لا توجد روابط تجريبية بعد.'
            : 'No broker trial links created yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {trials.map((tr) => {
            const fullUrl = `${origin}${tr.share_path}`
            const st = STATUS_META[tr.derived_status]
            const pctUsed =
              tr.voice_limit_sec > 0
                ? Math.min(100, Math.round((tr.voice_used_sec / tr.voice_limit_sec) * 100))
                : 100
            const lastStepLabel = tr.last_step
              ? STEP_LABELS[tr.last_step]?.[lang] || tr.last_step
              : lang === 'ru'
              ? 'Не заходил'
              : lang === 'ar'
              ? 'لم يدخل بعد'
              : 'Not opened'
            const isOpen = expandedId === tr.id

            return (
              <article key={tr.id} className="luxury-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif-display text-xl font-semibold">{tr.brand_name}</span>
                      <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[10px]">
                        {tr.id}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                        {st.label[lang]}
                      </span>
                      <span className="text-[11px] uppercase opacity-65">
                        {tr.niche} · {tr.market}
                        {tr.device ? ` · ${tr.device}` : ''}
                        {tr.last_lang ? ` · ${tr.last_lang.toUpperCase()}` : ''}
                      </span>
                    </div>

                    <p className="text-xs opacity-80">
                      <strong className="text-[var(--ring)]">
                        {lang === 'ru' ? 'Последний шаг:' : lang === 'ar' ? 'توقف عند:' : 'Stopped at:'}
                      </strong>{' '}
                      {lastStepLabel}
                      {tr.last_step_detail ? ` (${tr.last_step_detail})` : ''} ·{' '}
                      <span className="opacity-70">
                        {lang === 'ru' ? 'На сайте:' : lang === 'ar' ? 'المدة:' : 'Dwell:'} {fmtSec(tr.total_dwell_sec)}
                      </span>{' '}
                      · <span className="opacity-70">{fmtAgo(tr.last_seen_at)}</span>
                    </p>

                    {/* Voice AI 3-min Bar */}
                    <div className="flex max-w-md items-center gap-3 pt-1 text-[11px]">
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono font-bold">
                        <Clock size={12} className="text-[var(--ring)]" />
                        <bdi dir="ltr">
                          {fmtSec(tr.voice_used_sec)} / {fmtSec(tr.voice_limit_sec)} ({fmtSec(tr.remaining_sec)} left)
                        </bdi>
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--muted)]">
                        <div
                          style={{ width: `${pctUsed}%` }}
                          className={`h-full rounded-full transition-all ${
                            tr.remaining_sec <= 0 ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Visited Steps Chips */}
                    {tr.steps_visited.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {tr.steps_visited.map((step) => (
                          <span
                            key={step}
                            className="rounded-full border border-[var(--border)] bg-[var(--muted)]/60 px-2 py-0.5 text-[10px] font-semibold"
                          >
                            ✓ {STEP_LABELS[step]?.[lang] || step}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(fullUrl)
                        setCopiedId(tr.id)
                        setTimeout(() => setCopiedId(null), 1800)
                      }}
                      className="btn-gold-luxury inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-extrabold"
                    >
                      {copiedId === tr.id ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedId === tr.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={fullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 font-semibold hover:border-[var(--ring)]"
                    >
                      <ExternalLink size={12} />
                      <span>Open</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleAction(tr.id, 'grant_3min')}
                      className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-bold text-emerald-700"
                    >
                      +3 min
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(tr.id, tr.status === 'revoked' ? 'restore' : 'revoke')}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-bold text-amber-800"
                    >
                      <ShieldBan size={12} />
                      <span>{tr.status === 'revoked' ? 'Restore' : 'Revoke'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(tr.id, 'delete')}
                      aria-label="Delete"
                      className="rounded-full border border-rose-500/35 p-1.5 text-rose-600"
                    >
                      <Trash2 size={13} />
                    </button>
                    {tr.events.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : tr.id)}
                        className="rounded-full border border-[var(--border)] p-1.5"
                      >
                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Event Timeline */}
                {isOpen && tr.events.length > 0 && (
                  <div className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-[11px]">
                    {tr.events.map((ev, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 opacity-80">
                        <span>
                          <strong>{STEP_LABELS[ev.step]?.[lang] || ev.step}</strong>
                          {ev.detail ? ` — ${ev.detail}` : ''}
                        </span>
                        <span className="font-mono text-[10px] opacity-65">{fmtAgo(ev.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
