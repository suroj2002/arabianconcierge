'use client'

import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Pause,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  TrendingUp,
  Volume2,
  XCircle,
} from 'lucide-react'
import type {
  CallAnalyticsSummary,
  RejectionReasonCode,
  VoiceCallRecord,
} from '@/lib/voice-calls-store'
import { ta } from '@/lib/i18n-admin'
import { getCurrencyDivisor } from '@/lib/utils/price'
import type { Lang } from '@/lib/types/database'

interface AdminBookingSummary {
  id: string
  total_cents: number
  deposit_cents: number
  currency: string
  payment_status: string
  created_at: string
}

interface AdminCallCenterViewProps {
  mode: 'analytics' | 'calls'
  lang: Lang
  calls: VoiceCallRecord[]
  analytics: CallAnalyticsSummary
  bookings?: AdminBookingSummary[]
  onOpenCallsTab?: () => void
}

const REASON_COLORS: Record<RejectionReasonCode, string> = {
  price_high: '#f43f5e',
  security_deposit: '#f59e0b',
  date_unavailable: '#a855f7',
  booked_elsewhere: '#38bdf8',
  just_browsing: '#94a3b8',
}

function formatMoney(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency || 'AED')
  const major = (amountCents || 0) / divisor
  return `${major.toLocaleString('en-US', {
    minimumFractionDigits: divisor === 1000 ? 2 : 0,
    maximumFractionDigits: divisor === 1000 ? 2 : 0,
  })} ${currency || 'AED'}`
}

function formatDuration(sec: number): string {
  const m = Math.floor((sec || 0) / 60)
  const s = Math.max(0, (sec || 0) % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function formatCallTime(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function AdminCallCenterView({
  mode,
  lang,
  calls,
  analytics,
  bookings = [],
  onOpenCallsTab,
}: AdminCallCenterViewProps) {
  const [dataScope, setDataScope] = useState<'all' | 'production' | 'test' | 'demo'>('all')
  const [dateRange, setDateRange] = useState<'7d' | '30d' | 'all'>('30d')
  const [callFilter, setCallFilter] = useState<'all' | 'purchased' | 'rejected' | 'thinking'>('all')
  const [expandedId, setExpandedId] = useState<string | null>(calls[0]?.id || null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [activeTurnIdx, setActiveTurnIdx] = useState<number>(-1)
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.25 | 1.5>(1)
  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const cancelSynthRef = useRef<boolean>(false)

  useEffect(() => {
    return () => {
      cancelSynthRef.current = true
      audioElRef.current?.pause()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  function stopPlayback() {
    cancelSynthRef.current = true
    if (audioElRef.current) {
      audioElRef.current.pause()
      audioElRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setPlayingId(null)
    setActiveTurnIdx(-1)
  }

  function playCallRecording(call: VoiceCallRecord) {
    if (playingId === call.id) {
      stopPlayback()
      return
    }
    stopPlayback()
    setExpandedId(call.id)
    setPlayingId(call.id)
    cancelSynthRef.current = false

    // 1. Real MP3 / WAV recording URL from Vapi / Twilio when connected!
    if (call.recording_url) {
      const audio = new Audio(call.recording_url)
      audio.playbackRate = playbackSpeed
      audio.onended = () => stopPlayback()
      audio.onerror = () => stopPlayback()
      audioElRef.current = audio
      audio.play().catch(() => stopPlayback())
      return
    }

    // 2. Spoken turn-by-turn dialog playback for web-voice & pre-Vapi call logs
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTimeout(() => stopPlayback(), 2500)
      return
    }

    const turns = call.transcript
    if (!turns || turns.length === 0) {
      stopPlayback()
      return
    }

    const speakTurn = (idx: number) => {
      if (cancelSynthRef.current || idx >= turns.length) {
        setPlayingId(null)
        setActiveTurnIdx(-1)
        return
      }
      setActiveTurnIdx(idx)
      const turn = turns[idx]
      const utter = new SpeechSynthesisUtterance(turn.text)
      const prefix = call.lang === 'ru' ? 'ru' : call.lang === 'ar' ? 'ar' : 'en'
      utter.lang = call.lang === 'ru' ? 'ru-RU' : call.lang === 'ar' ? 'ar-SA' : 'en-US'
      const voices = window.speechSynthesis.getVoices()
      const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix))
      if (langVoices.length > 1) {
        utter.voice = turn.speaker === 'ai' ? langVoices[0] : langVoices[1]
      } else if (langVoices[0]) {
        utter.voice = langVoices[0]
      }
      utter.pitch = turn.speaker === 'ai' ? 1.0 : 0.88
      utter.rate = playbackSpeed * 1.03
      utter.onend = () => speakTurn(idx + 1)
      utter.onerror = () => speakTurn(idx + 1)
      window.speechSynthesis.speak(utter)
    }

    speakTurn(0)
  }

  const reasonLabel = (code: RejectionReasonCode | null): string => {
    if (!code) return ''
    const key = `reason_${code}` as Parameters<typeof ta>[1]
    return ta(lang, key)
  }

  // =======================================================================
  // MODE 1: EXECUTIVE ANALYTICS & CHARTS VIEW
  // =======================================================================
  if (mode === 'analytics') {
    const activeReasons = analytics.rejectionBreakdown.filter((r) => r.count > 0)
    // Build SVG Donut segments
    const radius = 54
    const circumference = 2 * Math.PI * radius
    let cumulativeFraction = 0
    const donutSlices = activeReasons.map((r) => {
      const fraction = analytics.rejectedCount > 0 ? r.count / analytics.rejectedCount : 0
      const dash = fraction * circumference
      const offset = -cumulativeFraction * circumference
      cumulativeFraction += fraction
      return {
        ...r,
        dash,
        offset,
        color: REASON_COLORS[r.reason],
      }
    })

    const maxDaily = Math.max(1, ...analytics.dailySeries.map((d) => d.calls))
    const funnelMax = Math.max(1, analytics.funnel.contacted)

    // Phase 12: Separated Demo / Test / Production & Date Range ROI Summary
    const cutoffMs =
      dateRange === '7d'
        ? Date.now() - 7 * 86400 * 1000
        : dateRange === '30d'
        ? Date.now() - 30 * 86400 * 1000
        : 0

    const filteredRoiBookings = bookings.filter((b) => {
      if (cutoffMs && Date.parse(b.created_at || '') < cutoffMs) return false
      if (dataScope === 'demo') return b.id.includes('demo') || b.id.startsWith('man-')
      if (dataScope === 'test') return b.id.startsWith('test_')
      if (dataScope === 'production') return !b.id.includes('demo') && !b.id.startsWith('test_')
      return true
    })
    const filteredRoiCalls = calls.filter((c) => {
      if (cutoffMs && Date.parse(c.created_at || '') < cutoffMs) return false
      if (dataScope === 'demo') return Boolean(c.is_sample)
      if (dataScope === 'production') return !c.is_sample
      return true
    })

    const confirmedBookings = filteredRoiBookings.filter((b) =>
      ['deposit_paid', 'full_paid'].includes(b.payment_status)
    )
    const cancelledCount = filteredRoiBookings.filter((b) => b.payment_status === 'cancelled').length
    const refundedCount = filteredRoiBookings.filter((b) => b.payment_status === 'refunded').length
    const retainedDepositCents = confirmedBookings.reduce((s, b) => s + (b.deposit_cents || 0), 0)
    const retainedBookingValueCents = confirmedBookings.reduce((s, b) => s + (b.total_cents || 0), 0)
    const voiceMinutesConsumed = Math.round(
      filteredRoiCalls.reduce((s, c) => s + (c.duration_sec || 0), 0) / 60
    )
    const estimatedAiCostUsd = Number((voiceMinutesConsumed * 0.14).toFixed(2))

    return (
      <section className="mt-6 space-y-6">
        {/* Phase 12: ROI & Business Metrics Extension (Separated Scope & Date Filter) */}
        <div className="luxury-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold">
                {lang === 'ru'
                  ? 'Бизнес-аналитика и ROI (разделение данных)'
                  : lang === 'ar'
                  ? 'تحليلات الأعمال والعائد (فصل البيانات)'
                  : 'Business & ROI Breakdown'}
              </h2>
              <p className="text-[11px] opacity-70">
                {lang === 'ru'
                  ? 'Депозиты и полная стоимость брони указаны раздельно. Отменённые и возвращённые не включены в выручку.'
                  : lang === 'ar'
                  ? 'يُفصل العربون عن إجمالي قيمة الحجز، ولا تُحتسب الحجوزات الملغاة أو المستردة كإيراد.'
                  : 'Deposits and total booking value are tracked separately. Unpaid, cancelled, and refunded items are excluded from retained revenue.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
              <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--muted)]/50 p-0.5">
                {(['all', 'production', 'test', 'demo'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setDataScope(sc)}
                    className={
                      'rounded-full px-2.5 py-1 capitalize ' +
                      (dataScope === sc ? 'btn-gold-luxury' : 'opacity-75')
                    }
                  >
                    {sc}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--muted)]/50 p-0.5">
                {(['7d', '30d', 'all'] as const).map((dr) => (
                  <button
                    key={dr}
                    type="button"
                    onClick={() => setDateRange(dr)}
                    className={
                      'rounded-full px-2.5 py-1 uppercase ' +
                      (dateRange === dr ? 'btn-gold-luxury' : 'opacity-75')
                    }
                  >
                    {dr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 text-xs">
            {[
              { k: 'AI Enquiries', v: String(filteredRoiCalls.length) },
              { k: 'Confirmed Bookings', v: String(confirmedBookings.length) },
              { k: 'Cancelled / Refunded', v: `${cancelledCount} / ${refundedCount}` },
              { k: 'Deposits Collected', v: formatMoney(retainedDepositCents, analytics.currency) },
              { k: 'Total Booking Value', v: formatMoney(retainedBookingValueCents, analytics.currency) },
              { k: 'Est. AI Cost (Voice)', v: `$${estimatedAiCostUsd.toFixed(2)} (${voiceMinutesConsumed}m)` },
            ].map((m) => (
              <div key={m.k} className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                <p className="text-[10px] font-bold uppercase opacity-65">{m.k}</p>
                <p className="mt-1 font-mono text-sm font-extrabold">{m.v}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Top Row: Conversion Funnel + Rejection Reasons Donut Chart */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Chart 1: Sales Conversion Funnel */}
          <div className="luxury-card p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif-display text-2xl font-semibold">
                  {ta(lang, 'funnelTitle')}
                </h2>
                <p className="mt-0.5 text-xs opacity-70">{ta(lang, 'funnelSub')}</p>
              </div>
              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-emerald-700">
                {ta(lang, 'conversionLabel')}: <bdi dir="ltr">{analytics.conversionRatePct}%</bdi>
              </span>
            </div>

            <div className="mt-6 space-y-4">
              {[
                { label: ta(lang, 'funnelStep1'), val: analytics.funnel.contacted, tone: 'from-[#ebd197] to-[#b88c40]' },
                { label: ta(lang, 'funnelStep2'), val: analytics.funnel.engaged, tone: 'from-sky-400 to-blue-500' },
                { label: ta(lang, 'funnelStep3'), val: analytics.funnel.paymentLinkSent, tone: 'from-amber-400 to-orange-500' },
                { label: ta(lang, 'funnelStep4'), val: analytics.funnel.purchased, tone: 'from-emerald-400 to-teal-500' },
              ].map((st, idx) => {
                const pct = Math.round((st.val / funnelMax) * 100)
                return (
                  <div key={idx}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold">{st.label}</span>
                      <span className="font-mono font-bold">
                        <bdi dir="ltr">
                          {st.val} ({pct}%)
                        </bdi>
                      </span>
                    </div>
                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                      <div
                        style={{ width: `${st.val > 0 ? Math.max(8, pct) : 0}%` }}
                        className={`h-full rounded-full bg-gradient-to-r ${st.tone} transition-all duration-700`}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Chart 2: Rejection Reasons Donut + Bar Breakdown */}
          <div className="luxury-card p-5 sm:p-6 lg:col-span-6">
            <h2 className="font-serif-display text-2xl font-semibold">
              {ta(lang, 'reasonsTitle')}
            </h2>
            <p className="mt-0.5 text-xs opacity-70">{ta(lang, 'reasonsSub')}</p>

            {analytics.rejectedCount === 0 ? (
              <p className="py-10 text-center text-xs opacity-65">{ta(lang, 'noRejectionData')}</p>
            ) : (
              <div className="mt-5 grid items-center gap-5 sm:grid-cols-12">
                {/* Pure SVG Donut */}
                <div className="relative mx-auto flex h-36 w-36 items-center justify-center sm:col-span-5">
                  <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="transparent"
                      stroke="var(--muted)"
                      strokeWidth="16"
                    />
                    {donutSlices.map((s) => (
                      <circle
                        key={s.reason}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="transparent"
                        stroke={s.color}
                        strokeWidth="16"
                        strokeDasharray={`${s.dash} ${circumference}`}
                        strokeDashoffset={s.offset}
                        strokeLinecap="butt"
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl font-extrabold">{analytics.rejectedCount}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-65">
                      {ta(lang, 'outcome_rejected')}
                    </span>
                  </div>
                </div>

                {/* Ranked Rejection Reasons List */}
                <div className="space-y-2.5 sm:col-span-7">
                  {analytics.rejectionBreakdown
                    .slice()
                    .sort((a, b) => b.count - a.count)
                    .map((item) => (
                      <div key={item.reason} className="text-xs">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: REASON_COLORS[item.reason] }}
                            />
                            <span className="truncate">{reasonLabel(item.reason)}</span>
                          </span>
                          <span className="shrink-0 font-mono font-bold">
                            <bdi dir="ltr">
                              {item.count} · {item.pct}%
                            </bdi>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                          <div
                            style={{
                              width: `${item.count > 0 ? Math.max(8, item.pct) : 0}%`,
                              backgroundColor: REASON_COLORS[item.reason],
                            }}
                            className="h-full rounded-full transition-all duration-500"
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Chart 3: 7-Day Calls vs. Purchases Dual Bar Chart + Quick Jump to Audio Calls */}
        <div className="luxury-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-[var(--ring)]" />
              <h3 className="font-serif-display text-2xl font-semibold">
                {ta(lang, 'weeklyTitle')}
              </h3>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#dec084]" />
                <span>{ta(lang, 'legendCalls')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span>{ta(lang, 'legendPurchased')}</span>
              </span>
              {onOpenCallsTab && (
                <button
                  type="button"
                  onClick={onOpenCallsTab}
                  className="btn-gold-luxury rounded-full px-3.5 py-1.5 text-[11px] font-extrabold"
                >
                  🎙️ {ta(lang, 'tabCalls')} →
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-7 gap-2 sm:gap-4">
            {analytics.dailySeries.map((day, idx) => {
              const callH = Math.round((day.calls / maxDaily) * 100)
              const buyH = Math.round((day.purchased / maxDaily) * 100)
              return (
                <div key={idx} className="flex flex-col items-center">
                  <div className="flex h-32 w-full items-end justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 px-1.5 pb-2 pt-4">
                    <div
                      title={`${ta(lang, 'legendCalls')}: ${day.calls}`}
                      style={{ height: `${day.calls > 0 ? Math.max(14, callH) : 4}%` }}
                      className="w-3 rounded-t-md bg-[#dec084] transition-all sm:w-4"
                    />
                    <div
                      title={`${ta(lang, 'legendPurchased')}: ${day.purchased}`}
                      style={{ height: `${day.purchased > 0 ? Math.max(14, buyH) : 4}%` }}
                      className="w-3 rounded-t-md bg-emerald-400 transition-all sm:w-4"
                    />
                  </div>
                  <span className="mt-2 font-mono text-[11px] font-bold opacity-75">
                    <bdi dir="ltr">{day.dayLabel}</bdi>
                  </span>
                  <span className="text-[10px] opacity-60">
                    <bdi dir="ltr">
                      {day.purchased}/{day.calls}
                    </bdi>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    )
  }

  // =======================================================================
  // MODE 2: RECORDED AI AUDIO CALLS, PLAYER & FULL TRANSCRIPTS
  // =======================================================================
  const filteredCalls = calls.filter((c) => {
    if (callFilter === 'purchased') return c.outcome === 'purchased'
    if (callFilter === 'rejected') return c.outcome === 'rejected'
    if (callFilter === 'thinking') return c.outcome === 'thinking' || c.outcome === 'callback_queued'
    return true
  })

  return (
    <section className="mt-6 space-y-4">
      {/* Filter Bar + Speed Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['all', `${ta(lang, 'callsFilterAll')} (${calls.length})`],
              ['purchased', `✅ ${ta(lang, 'callsFilterPurchased')} (${analytics.purchasedCount})`],
              ['rejected', `❌ ${ta(lang, 'callsFilterRejected')} (${analytics.rejectedCount})`],
              ['thinking', `⏳ ${ta(lang, 'callsFilterThinking')} (${analytics.thinkingCount})`],
            ] as Array<[typeof callFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCallFilter(key)}
              className={
                'rounded-full border px-3.5 py-1.5 font-bold transition ' +
                (callFilter === key
                  ? 'btn-gold-luxury border-transparent'
                  : 'border-[var(--border)] bg-[var(--card)] opacity-80 hover:opacity-100')
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] p-1 text-[11px] font-bold">
          {([1, 1.25, 1.5] as Array<1 | 1.25 | 1.5>).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setPlaybackSpeed(spd)}
              className={
                'rounded-full px-2.5 py-0.5 transition ' +
                (playbackSpeed === spd
                  ? 'bg-[var(--ring)] text-black'
                  : 'opacity-70 hover:opacity-100')
              }
            >
              <bdi dir="ltr">{spd}x</bdi>
            </button>
          ))}
        </div>
      </div>

      {/* Recorded Calls List */}
      <div className="space-y-3.5">
        {filteredCalls.map((call) => {
          const isPlaying = playingId === call.id
          const isExpanded = expandedId === call.id
          const digits = (call.customer_phone || '').replace(/\D/g, '')
          const dirKey = `dir_${call.direction}` as Parameters<typeof ta>[1]
          const outKey = `outcome_${call.outcome}` as Parameters<typeof ta>[1]

          return (
            <article key={call.id} className="luxury-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                {/* Left: Caller Identity, Timestamp, Model & Outcome */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--ring)]">
                      {call.direction === 'inbound' ? (
                        <PhoneIncoming size={11} />
                      ) : (
                        <PhoneOutgoing size={11} />
                      )}
                      <span>{ta(lang, dirKey)}</span>
                    </span>

                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-extrabold uppercase">
                      {call.lang}
                    </span>
                    {call.recording_url && (
                      <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                        🎧 MP3
                      </span>
                    )}

                    {call.outcome === 'purchased' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 size={12} />
                        <span>
                          {ta(lang, outKey)} · <bdi dir="ltr">{formatMoney(call.deposit_cents, call.currency)}</bdi>
                        </span>
                      </span>
                    ) : call.outcome === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        <XCircle size={12} />
                        <span>
                          {ta(lang, outKey)}
                          {call.rejection_reason ? ` — ${reasonLabel(call.rejection_reason)}` : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Clock size={12} />
                        <span>{ta(lang, outKey)}</span>
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-bold sm:text-lg">
                    {call.customer_name}{' '}
                    <span className="font-mono text-xs font-normal opacity-75">
                      · <bdi dir="ltr">{call.customer_phone}</bdi>
                    </span>
                  </h3>

                  <p className="mt-0.5 text-xs opacity-75">
                    <span className="font-semibold text-[var(--ring)]">{call.item_name}</span> ·{' '}
                    <bdi dir="ltr">{formatCallTime(call.created_at)}</bdi> ·{' '}
                    <bdi dir="ltr">{formatDuration(call.duration_sec)}</bdi>
                  </p>
                </div>

                {/* Right: Inline Audio Waveform Player + Transcript Toggle + WhatsApp */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playCallRecording(call)}
                    className={
                      'inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold transition ' +
                      (isPlaying
                        ? 'bg-rose-500 text-white'
                        : 'btn-gold-luxury')
                    }
                  >
                    {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                    <span>{isPlaying ? ta(lang, 'stopAudioBtn') : ta(lang, 'playAudioBtn')}</span>
                    {isPlaying && (
                      <span className="ms-1 inline-flex h-3.5 items-center gap-0.5">
                        {[0.05, 0.2, 0.1, 0.3].map((d, i) => (
                          <span
                            key={i}
                            style={{ animationDelay: `${d}s` }}
                            className="wave-bar h-3.5 w-0.5 rounded-full bg-white"
                          />
                        ))}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : call.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)]/60 px-3.5 py-2 text-xs font-bold transition hover:border-[var(--ring)]"
                  >
                    <FileText size={13} />
                    <span>
                      {isExpanded ? ta(lang, 'hideTranscriptBtn') : ta(lang, 'viewTranscriptBtn')}
                    </span>
                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {digits.length >= 7 && (
                    <a
                      href={`https://wa.me/${digits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#25D366] px-3.5 py-2 text-xs font-extrabold text-[#052110]"
                    >
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>

              {/* Expandable Executive Summary + Full Recorded Transcript */}
              {isExpanded && (
                <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4 text-xs">
                  <div className="rounded-2xl border border-[var(--ring)]/30 bg-[var(--ring)]/10 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ring)]">
                      {ta(lang, 'aiSummaryLabel')}
                    </p>
                    <p className="mt-1 leading-relaxed">{call.ai_summary}</p>
                  </div>

                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider opacity-65">
                      {ta(lang, 'fullTranscriptLabel')}
                    </p>
                    <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--muted)]/40 p-3.5">
                      {call.transcript.map((turn, idx) => {
                        const isCurrentSpoken = isPlaying && activeTurnIdx === idx
                        return (
                          <div
                            key={idx}
                            className={
                              'flex items-start gap-2.5 rounded-xl p-2 transition ' +
                              (isCurrentSpoken
                                ? 'border border-[var(--ring)] bg-[var(--ring)]/15'
                                : '')
                            }
                          >
                            <span
                              className={
                                'mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ' +
                                (turn.speaker === 'ai'
                                  ? 'bg-[var(--ring)]/20 text-[var(--ring)]'
                                  : 'border border-[var(--border)] bg-[var(--card-solid)] opacity-90')
                              }
                            >
                              {turn.speaker === 'ai' ? 'AI' : 'Client'} · <bdi dir="ltr">{turn.time}</bdi>
                            </span>
                            <p className="flex-1 leading-relaxed">{turn.text}</p>
                            {isCurrentSpoken && (
                              <Volume2 size={14} className="mt-0.5 shrink-0 animate-pulse text-[var(--ring)]" />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
