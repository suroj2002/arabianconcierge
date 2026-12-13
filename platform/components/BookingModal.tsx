'use client'

import { useMemo, useState } from 'react'
import { CheckCircle2, Clock, ExternalLink, ShieldCheck, X } from 'lucide-react'
import type { CatalogItemView, MarketConfig, NicheConfig } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { t, type Lang } from '@/lib/i18n-ui'

interface BookingModalProps {
  item: CatalogItemView
  lang: Lang
  brandName: string
  operatorWhatsApp: string
  operatorId?: string
  paymentLinkUrl?: string | null
  market: MarketConfig
  niche: NicheConfig
  onClose: () => void
  onSlotLocked: (itemId: string, state: 'locked' | 'hold', refCode: string) => void
}

export default function BookingModal({
  item,
  lang,
  brandName,
  operatorWhatsApp,
  paymentLinkUrl,
  market,
  niche,
  onClose,
  onSlotLocked,
}: BookingModalProps) {
  const tomorrow = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), [])
  const [form, setForm] = useState({
    name: '',
    phone: '',
    date: tomorrow,
    time: niche.id === 'stays' ? '15:00' : '17:00',
    duration: niche.durations[0]?.value || '2h',
    extraInfo: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resultState, setResultState] = useState<{
    mode: 'instant_locked' | 'payment_link_hold'
    refCode: string
    depositFormatted: string
    totalFormatted: string
    whatsappUrl?: string | null
    paymentLinkUrl?: string | null
  } | null>(null)

  const calc = useMemo(() => {
    const dur = niche.durations.find((d) => d.value === form.duration) || niche.durations[0]
    const divisor = getCurrencyDivisor(item.currency)
    const unitMajor = item.basePriceCents / divisor
    const subMajor = unitMajor * dur.mult
    const vatMajor = subMajor * item.vatRate
    const totalMajor = subMajor + vatMajor
    const depositMajor = totalMajor * 0.2
    const usdTotal = Math.round(totalMajor / market.usdRate)
    const usdDeposit = Math.round(depositMajor / market.usdRate)

    const fmt = (val: number) =>
      val.toLocaleString('en-US', {
        minimumFractionDigits: divisor === 1000 ? 2 : 0,
        maximumFractionDigits: divisor === 1000 ? 2 : 0,
      })

    return {
      dur,
      subStr: `${fmt(subMajor)} ${item.currency}`,
      vatStr: `${fmt(vatMajor)} ${item.currency}`,
      totalStr: `${fmt(totalMajor)} ${item.currency}`,
      depositStr: `${fmt(depositMajor)} ${item.currency}`,
      usdTotal,
      usdDeposit,
    }
  }, [item, form.duration, niche.durations, market.usdRate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const paymentChoice = paymentLinkUrl ? 'payment_link_hold' : 'deposit_online'
      const res = await fetch('/api/public/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item.id,
          brandName,
          operatorWhatsApp,
          market: market.id,
          niche: niche.id,
          lang,
          paymentChoice,
          paymentLinkUrl: paymentLinkUrl || undefined,
          startDate: form.date || tomorrow,
          endDate: form.date || tomorrow,
          startTime: form.time || '17:00',
          durationValue: form.duration,
          customerName: form.name,
          customerPhone: form.phone,
          extraInfo: form.extraInfo || undefined,
        }),
      })

      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        setError(json?.error || t(lang, 'errInvalidPhone'))
        return
      }

      const data = json.data
      if (data.mode === 'redirect' && (data.checkoutUrl || data.url)) {
        window.location.href = data.checkoutUrl || data.url
        return
      }

      if (data.mode === 'payment_link_hold') {
        onSlotLocked(item.id, 'hold', data.refCode)
        setResultState({
          mode: 'payment_link_hold',
          refCode: data.refCode,
          depositFormatted: data.priceCalculation?.deposit || calc.depositStr,
          totalFormatted: data.priceCalculation?.total || calc.totalStr,
          whatsappUrl: data.whatsappUrl,
          paymentLinkUrl: data.paymentLinkUrl,
        })
        return
      }

      onSlotLocked(item.id, 'locked', data.refCode)
      setResultState({
        mode: 'instant_locked',
        refCode: data.refCode,
        depositFormatted: data.priceCalculation?.deposit || calc.depositStr,
        totalFormatted: data.priceCalculation?.total || calc.totalStr,
        whatsappUrl: data.whatsappUrl,
      })
    } catch {
      setError(t(lang, 'errNetwork'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="luxury-modal flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ring)]">
              {brandName} · {market.city[lang]}
            </p>
            <h3 className="font-serif-display mt-0.5 truncate text-2xl font-semibold">{item.name}</h3>
            <p className="mt-0.5 truncate text-xs opacity-70">{item.specs[lang]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="shrink-0 rounded-full border border-[var(--border)] p-2 transition hover:border-[var(--ring)]"
          >
            <X size={16} />
          </button>
        </div>

        {resultState ? (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-center">
              {resultState.mode === 'payment_link_hold' ? (
                <Clock className="mx-auto mb-2 text-amber-400" size={34} />
              ) : (
                <CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={34} />
              )}
              <h4 className="font-serif-display text-2xl font-semibold">
                {resultState.mode === 'payment_link_hold'
                  ? t(lang, 'holdTitle')
                  : t(lang, 'voucherTitle')}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed opacity-80">
                {resultState.mode === 'payment_link_hold'
                  ? t(lang, 'holdSub')
                  : t(lang, 'voucherSub')}
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-1.5 text-xs font-bold">
                <span>{t(lang, 'refLabel')}:</span>
                <bdi dir="ltr" className="text-[var(--ring)]">#{resultState.refCode}</bdi>
              </div>

              <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs opacity-85">
                <span>
                  <bdi dir="ltr">{form.date} · {form.time}</bdi>
                </span>
                <span>·</span>
                <span>
                  {t(lang, 'depositShort')}: <bdi dir="ltr" className="font-bold">{resultState.depositFormatted}</bdi>
                </span>
              </div>
            </div>

            {resultState.mode === 'payment_link_hold' && resultState.paymentLinkUrl && (
              <a
                href={resultState.paymentLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3.5 text-center text-sm font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
              >
                <span>{t(lang, 'openPaymentLink')}</span>
                <ExternalLink size={15} />
              </a>
            )}

            {resultState.whatsappUrl && (
              <a
                href={resultState.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full rounded-full bg-[#25D366] py-3.5 text-center text-sm font-bold text-[#062211]"
              >
                {t(lang, 'sendWaVoucher')}
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full border border-[var(--border)] py-3 text-xs font-bold uppercase tracking-wider"
            >
              {t(lang, 'doneClose')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Scrollable Form Fields */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <label className="col-span-2">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'yourName')}
                  </span>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={t(lang, 'namePlaceholder')}
                    className="w-full"
                    autoComplete="name"
                  />
                </label>

                <label className="col-span-2">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'phone')}
                  </span>
                  <input
                    required
                    type="tel"
                    dir="ltr"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full text-left"
                    autoComplete="tel"
                    placeholder={market.phonePlaceholder}
                  />
                </label>

                <label>
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'date')}
                  </span>
                  <input
                    required
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full"
                    dir="ltr"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'time')}
                  </span>
                  <input
                    required
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="w-full"
                    dir="ltr"
                  />
                </label>

                <label className="col-span-2">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'packageLabel')}
                  </span>
                  <select
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                    className="w-full"
                  >
                    {niche.durations.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label[lang]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="col-span-2">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {niche.extraField[lang].label}
                  </span>
                  <input
                    value={form.extraInfo}
                    onChange={(e) => setForm({ ...form, extraInfo: e.target.value })}
                    placeholder={niche.extraField[lang].placeholder}
                    className="w-full"
                  />
                </label>
              </div>

              <div className="mt-4 space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-3.5 text-sm">
                <div className="flex items-center justify-between text-xs opacity-75">
                  <span>{t(lang, 'subtotal')}</span>
                  <bdi dir="ltr">{calc.subStr}</bdi>
                </div>
                <div className="flex items-center justify-between text-xs opacity-75">
                  <span>
                    {item.vatRate > 0
                      ? `${t(lang, 'vatLabel')} (${Math.round(item.vatRate * 100)}%)`
                      : t(lang, 'taxFree')}
                  </span>
                  <bdi dir="ltr">{calc.vatStr}</bdi>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--border)] pt-1.5 font-semibold">
                  <span>{t(lang, 'total')}</span>
                  <bdi dir="ltr">
                    {calc.totalStr}{' '}
                    <span className="text-xs font-normal opacity-65">
                      (~${calc.usdTotal.toLocaleString()})
                    </span>
                  </bdi>
                </div>
                <div className="flex items-center justify-between pt-0.5 text-sm font-bold text-[var(--ring)] sm:text-base">
                  <span>{t(lang, 'deposit')}</span>
                  <bdi dir="ltr">
                    {calc.depositStr}{' '}
                    <span className="text-xs font-normal opacity-75">
                      (~${calc.usdDeposit.toLocaleString()})
                    </span>
                  </bdi>
                </div>
                <p className="pt-0.5 text-[11px] opacity-65">{t(lang, 'balanceNote')}</p>
              </div>
            </div>

            {/* Pinned Bottom Action Bar — Always Visible on Desktop & Mobile */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--card)] px-5 py-3.5">
              {error && (
                <p className="mb-2.5 rounded-xl border border-red-400/40 bg-red-500/10 p-2.5 text-xs leading-relaxed text-red-500">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[var(--accent)] py-3.5 text-sm font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95 disabled:opacity-60"
              >
                {loading
                  ? t(lang, 'processing')
                  : paymentLinkUrl
                  ? t(lang, 'payViaOperatorLink')
                  : t(lang, 'payDeposit')}
              </button>

              <div className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] opacity-65">
                <ShieldCheck size={13} className="shrink-0 text-[var(--ring)]" />
                <span>{t(lang, 'antiFakeBadge')}</span>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
