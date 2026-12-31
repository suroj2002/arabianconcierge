'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, Clock, Copy, CreditCard, ExternalLink, FileCheck2, Gift, Link2, QrCode, ShieldCheck, Upload, Wallet, X } from 'lucide-react'
import type { CatalogItemView, MarketConfig, NicheConfig } from '@/lib/catalog-fallback'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { t, type Lang } from '@/lib/i18n-ui'
import { loadSandboxState, type UpsellItem } from '@/lib/sandbox-store'
import { trackTrialStep } from '@/lib/trial-client'

export interface ChatHistoryEntry {
  role: 'assistant' | 'user'
  text: string
}

interface BookingModalProps {
  item: CatalogItemView
  initialVariantId?: string
  lockedVariantKeys: Record<string, { state: 'locked' | 'hold'; refCode: string }>
  lang: Lang
  brandName: string
  operatorWhatsApp: string
  operatorId?: string
  paymentLinkUrl?: string | null
  usdtWallet?: string | null
  usdtBep20Wallet?: string | null
  telegramBotUsername?: string | null
  /** Which hosted gateways the server has configured (keys never exposed). */
  onlinePayments?: { stripeEnabled: boolean; ziinaEnabled: boolean }
  market: MarketConfig
  niche: NicheConfig
  aiChatHistory: ChatHistoryEntry[]
  onClose: () => void
  onSlotLocked: (itemId: string, variantId: string, state: 'locked' | 'hold', refCode: string) => void
}

export default function BookingModal({
  item,
  initialVariantId,
  lockedVariantKeys,
  lang,
  brandName,
  operatorWhatsApp,
  paymentLinkUrl,
  usdtWallet,
  usdtBep20Wallet,
  onlinePayments = { stripeEnabled: false, ziinaEnabled: false },
  market,
  niche,
  aiChatHistory,
  onClose,
  onSlotLocked,
}: BookingModalProps) {
  const tomorrow = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), [])

  // Close Booking Modal on Escape key (matching Voice AI modal)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const isVariantOpen = (vId: string) => {
    const v = item.variants.find((x) => x.id === vId)
    if (!v || v.status !== 'available') return false
    return !lockedVariantKeys[`${item.id}:${vId}`]
  }

  const firstOpenVariant =
    (initialVariantId && isVariantOpen(initialVariantId) ? initialVariantId : null) ||
    item.variants.find((v) => isVariantOpen(v.id))?.id ||
    item.variants[0]?.id ||
    'standard'

  const [selectedVariantId, setSelectedVariantId] = useState(firstOpenVariant)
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

  const onlineEnabled = Boolean(onlinePayments.stripeEnabled || onlinePayments.ziinaEnabled)
  // Default: operator shared a payment link -> use it; otherwise prefer hosted online checkout when configured.
  const [paymentMethod, setPaymentMethod] = useState<'deposit_online' | 'payment_link_hold'>(
    paymentLinkUrl ? 'payment_link_hold' : onlineEnabled ? 'deposit_online' : 'payment_link_hold'
  )

  // Step 2: 15-min Hold + Live Crypto (USDT TRC20/BEP20) / Official Bank Link + QR Voucher + KYC + WhatsApp Export
  const [paymentStep, setPaymentStep] = useState<{
    refCode: string
    bookingId?: string
    depositFormatted: string
    totalFormatted: string
    paymentLinkUrl: string | null
  } | null>(null)
  const [step2Tab, setStep2Tab] = useState<'crypto' | 'link'>(
    paymentLinkUrl ? 'link' : 'crypto'
  )
  const [walletCopied, setWalletCopied] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(15 * 60)
  const [receiptRef, setReceiptRef] = useState('')
  const [receiptFileName, setReceiptFileName] = useState('')
  const [kycFileName, setKycFileName] = useState('')
  const [submittedConfirmation, setSubmittedConfirmation] = useState(false)
  const [verifyingTx, setVerifyingTx] = useState(false)
  const [txVerifyResult, setTxVerifyResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [availableUpsells, setAvailableUpsells] = useState<UpsellItem[]>([])
  const [pickedUpsellIds, setPickedUpsellIds] = useState<string[]>([])

  useEffect(() => {
    const sb = loadSandboxState()
    setAvailableUpsells((sb.upsellsByNiche[niche.id] || []).filter((u) => u.enabled))
  }, [niche.id])

  useEffect(() => {
    if (!paymentStep) return
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [paymentStep])

  const selectedVariant =
    item.variants.find((v) => v.id === selectedVariantId) || item.variants[0]

  const aiSummaryText = useMemo(() => {
    const userMsgs = aiChatHistory.filter((m) => m.role === 'user')
    if (userMsgs.length === 0) return ''
    return aiChatHistory
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Client' : 'AI'}: ${m.text}`)
      .join('\n')
  }, [aiChatHistory])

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

  const selectedUpsellsSummary = useMemo(() => {
    const chosen = availableUpsells.filter((u) => pickedUpsellIds.includes(u.id))
    if (chosen.length === 0) return ''
    return chosen.map((u) => `${u.name[lang]} (${u.priceLabel})`).join(', ')
  }, [availableUpsells, pickedUpsellIds, lang])

  const combinedExtraInfo = useMemo(() => {
    return [
      form.extraInfo.trim(),
      selectedUpsellsSummary ? `Add-ons: ${selectedUpsellsSummary}` : '',
      kycFileName ? `KYC Doc: ${kycFileName}` : '',
    ]
      .filter(Boolean)
      .join(' | ')
  }, [form.extraInfo, selectedUpsellsSummary, kycFileName])

  // Build dynamic WhatsApp URL containing ALL client fields + selected color/unit + receipt/ref + AI chat history!
  const finalWhatsappUrl = useMemo(() => {
    if (!paymentStep) return ''
    const waDigits = operatorWhatsApp.replace(/\D/g, '') || market.defaultWhatsApp
    const variantLabel = selectedVariant?.label[lang] || ''
    const receiptCombined = [
      receiptRef.trim(),
      receiptFileName ? `Receipt: ${receiptFileName}` : '',
      kycFileName ? `KYC: ${kycFileName}` : '',
    ]
      .filter(Boolean)
      .join(' | ')

    const paymentMethodText =
      step2Tab === 'crypto'
        ? `USDT · ${calc.usdDeposit} USDT`
        : `Operator Link (${paymentStep.depositFormatted})`

    const lines = [
      lang === 'ru'
        ? `✅ БРОНЬ + ЧЕК ОПЛАТЫ #${paymentStep.refCode} (${brandName})`
        : lang === 'ar'
        ? `✅ تأكيد حجز + إيصال الدفع #${paymentStep.refCode} (${brandName})`
        : `✅ BOOKING + PAYMENT RECEIPT #${paymentStep.refCode} (${brandName})`,
      `${lang === 'ru' ? 'Модель и цвет' : lang === 'ar' ? 'الموديل واللون' : 'Model & Edition'}: ${item.name}${variantLabel ? ` — ${variantLabel}` : ''}`,
      `${lang === 'ru' ? 'Дата и время' : lang === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}: ${form.date} · ${form.time}`,
      `${lang === 'ru' ? 'Пакет' : lang === 'ar' ? 'الباقة' : 'Package'}: ${calc.dur.label[lang]}`,
      `${lang === 'ru' ? 'Клиент' : lang === 'ar' ? 'العميل' : 'Client'}: ${form.name} (${form.phone})`,
      combinedExtraInfo
        ? `${lang === 'ru' ? 'Детали и доп. услуги' : lang === 'ar' ? 'التفاصيل والإضافات' : 'Details & Add-ons'}: ${combinedExtraInfo}`
        : '',
      `${lang === 'ru' ? 'Итого' : lang === 'ar' ? 'الإجمالي' : 'Total'}: ${paymentStep.totalFormatted} | ${lang === 'ru' ? 'Депозит 20%' : lang === 'ar' ? 'العربون 20%' : '20% Deposit'}: ${paymentStep.depositFormatted}`,
      `💳 ${lang === 'ru' ? 'Способ оплаты' : lang === 'ar' ? 'طريقة الدفع' : 'Payment Method'}: ${paymentMethodText}`,
      receiptCombined
        ? `🧾 ${lang === 'ru' ? 'Чек / Документы' : lang === 'ar' ? 'الإيصال / المستندات' : 'Receipt / KYC'}: ${receiptCombined}`
        : `🧾 ${lang === 'ru' ? 'Оплата по ссылке выполнена (прошу проверить SMS банка)' : lang === 'ar' ? 'تم الدفع عبر الرابط (يرجى التحقق من إشعار البنك)' : 'Paid via official link (please verify transfer)'}`,
      aiSummaryText
        ? `\n🤖 ${lang === 'ru' ? 'История чата с AI-консьержем' : lang === 'ar' ? 'ملخص محادثة المساعد الذكي' : 'AI Concierge Chat History'}:\n${aiSummaryText}`
        : '',
    ].filter(Boolean)

    return `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`
  }, [
    paymentStep,
    step2Tab,
    calc.usdDeposit,
    operatorWhatsApp,
    market.defaultWhatsApp,
    selectedVariant,
    lang,
    receiptRef,
    receiptFileName,
    kycFileName,
    combinedExtraInfo,
    brandName,
    item.name,
    form,
    calc.dur.label,
    aiSummaryText,
  ])

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!isVariantOpen(selectedVariantId)) {
      setError(t(lang, 'bookedPickAnother'))
      return
    }
    setLoading(true)
    trackTrialStep('booking_payment', { detail: `${item.name} · ${paymentMethod}`, lang })

    try {
      const res = await fetch('/api/public/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item.id,
          variantId: selectedVariantId,
          variantLabel: selectedVariant?.label[lang] || selectedVariant?.label.en,
          brandName,
          operatorWhatsApp,
          market: market.id,
          niche: niche.id,
          lang,
          paymentChoice: paymentMethod,
          paymentLinkUrl: paymentLinkUrl || undefined,
          aiChatSummary: aiSummaryText || undefined,
          startDate: form.date || tomorrow,
          endDate: form.date || tomorrow,
          startTime: form.time || '17:00',
          durationValue: form.duration,
          customerName: form.name,
          customerPhone: form.phone,
          extraInfo: combinedExtraInfo || undefined,
        }),
      })

      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        // Gateway unavailable but operator link exists -> degrade gracefully into the 15-min hold flow.
        if (json?.code === 'PAYMENT_GATEWAY_UNAVAILABLE' && json?.data?.fallbackPaymentLinkUrl && json?.data?.refCode) {
          onSlotLocked(item.id, selectedVariantId, 'hold', json.data.refCode)
          setSecondsLeft(15 * 60)
          setPaymentStep({
            refCode: json.data.refCode,
            bookingId: json.data.bookingId,
            depositFormatted: calc.depositStr,
            totalFormatted: calc.totalStr,
            paymentLinkUrl: json.data.fallbackPaymentLinkUrl,
          })
          return
        }
        setError(
          json?.code === 'PAYMENT_GATEWAY_UNAVAILABLE' || json?.code === 'PAYMENT_NOT_CONFIGURED'
            ? t(lang, 'payGatewayError')
            : json?.error || t(lang, 'errInvalidPhone')
        )
        return
      }

      const data = json.data
      if (data.mode === 'redirect' && (data.checkoutUrl || data.url)) {
        window.location.href = data.checkoutUrl || data.url
        return
      }

      // Place a 15-minute HOLD on ONLY the chosen color/variant (other colors stay open!)
      onSlotLocked(item.id, selectedVariantId, 'hold', data.refCode)
      // Also mirror into visitor's browser-isolated ?sandbox=1 Admin key so "Try Admin" shows their test booking immediately!
      try {
        const vKey = `ac_visitor_sandbox_${niche.id}_v1`
        const rawV = localStorage.getItem(vKey)
        const parsedV = rawV ? JSON.parse(rawV) : null
        const div = getCurrencyDivisor(item.currency)
        const durMult = calc.dur.mult
        const totCents = Math.round(item.basePriceCents * durMult * (1 + item.vatRate))
        const depCents = Math.round(totCents * 0.2)
        const vBooking = {
          id: data.bookingId || `${data.refCode.toLowerCase()}-test`,
          item_id: item.id,
          customer_name: form.name,
          customer_phone: form.phone,
          start_date: form.date || tomorrow,
          start_time: form.time || '17:00',
          total_cents: totCents || Math.round(1000 * div),
          deposit_cents: depCents || Math.round(200 * div),
          currency: item.currency,
          payment_status: 'awaiting_verification',
          extra_info: combinedExtraInfo || null,
          created_at: new Date().toISOString(),
          items: { name: item.name },
        }
        const nextV = {
          ...(parsedV || {}),
          bookings: [vBooking, ...(Array.isArray(parsedV?.bookings) ? parsedV.bookings : [])],
        }
        localStorage.setItem(vKey, JSON.stringify(nextV))
      } catch {}
      setSecondsLeft(15 * 60)
      setPaymentStep({
        refCode: data.refCode,
        bookingId: data.bookingId,
        depositFormatted: data.priceCalculation?.deposit || calc.depositStr,
        totalFormatted: data.priceCalculation?.total || calc.totalStr,
        paymentLinkUrl: data.paymentLinkUrl || paymentLinkUrl || null,
      })
    } catch {
      setError(t(lang, 'errNetwork'))
    } finally {
      setLoading(false)
    }
  }

  function handleConfirmAndOpenWhatsApp() {
    if (!paymentStep) return
    setSubmittedConfirmation(true)
    // IMPORTANT: Never mark a slot as permanently 'locked' on client button click!
    // It stays 'hold' (awaiting operator/bank/webhook verification) until real payment clears.
    onSlotLocked(item.id, selectedVariantId, 'hold', paymentStep.refCode)

    // Server-side delivery (Step-1 already alerted Telegram at hold creation):
    // also notify operator + platform owner NOW with receipt ref + AI chat history,
    // so the lead survives even if the client closes WhatsApp without sending.
    void fetch('/api/public/booking/receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        refCode: paymentStep.refCode,
        brandName,
        operatorWhatsApp,
        itemName: item.name,
        variantLabel: selectedVariant?.label[lang] || selectedVariant?.label.en,
        customerName: form.name,
        customerPhone: form.phone,
        startDate: form.date,
        startTime: form.time,
        depositFormatted: paymentStep.depositFormatted,
        totalFormatted: paymentStep.totalFormatted,
        currency: item.currency,
        paymentReference: receiptRef.trim() || undefined,
        receiptFileName: [receiptFileName, kycFileName ? `KYC:${kycFileName}` : ''].filter(Boolean).join(', ') || undefined,
        extraInfo: combinedExtraInfo || undefined,
        aiChatSummary: aiSummaryText || undefined,
      }),
    }).catch(() => {})

    window.open(finalWhatsappUrl, '_blank', 'noopener,noreferrer')
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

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
              {brandName} · {paymentStep ? t(lang, 'step2Badge') : t(lang, 'step1Badge')}
            </p>
            <h3 className="font-serif-display mt-0.5 truncate text-2xl font-semibold">{item.name}</h3>
            <p className="mt-0.5 truncate text-xs opacity-70">
              {selectedVariant ? `${selectedVariant.label[lang]} · ` : ''}
              {item.specs[lang]}
            </p>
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

        {/* STEP 2: 15-Minute Hold + Official Payment Link + Receipt Upload + WhatsApp Export */}
        {paymentStep ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-8 pt-4">
              {/* Countdown & Reference Banner */}
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                    <Clock size={16} />
                    <span>
                      {t(lang, 'holdCountdownLabel')} <bdi dir="ltr">{mm}:{ss}</bdi>
                    </span>
                  </div>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-0.5 text-[11px] font-bold">
                    <bdi dir="ltr">#{paymentStep.refCode}</bdi>
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed opacity-85">
                  {t(lang, 'holdSub')}
                </p>
              </div>

              {/* 1. Live Deposit Payment — Crypto (USDT TRC20/BEP20) & Official Payment Link */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--ring)]">
                  {t(lang, 'stepPayTitle')}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStep2Tab('crypto')}
                    className={
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ' +
                      (step2Tab === 'crypto'
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'border-[var(--border)] bg-[var(--card)] opacity-80')
                    }
                  >
                    <Wallet size={13} />
                    <span>{t(lang, 'payTabCrypto')}</span>
                  </button>
                  {paymentStep.paymentLinkUrl && (
                    <button
                      type="button"
                      onClick={() => setStep2Tab('link')}
                      className={
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ' +
                        (step2Tab === 'link'
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                          : 'border-[var(--border)] bg-[var(--card)] opacity-80')
                      }
                    >
                      <Link2 size={13} />
                      <span>{t(lang, 'payTabBank')}</span>
                    </button>
                  )}
                </div>

                {step2Tab === 'crypto' && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{t(lang, 'depositShort')}</span>
                      <bdi dir="ltr" className="text-sm text-[var(--ring)]">
                        {calc.usdDeposit.toLocaleString()} USDT ({paymentStep.depositFormatted})
                      </bdi>
                    </div>
                    <p className="text-[11px] opacity-70">{t(lang, 'cryptoNetwork')}</p>
                    {usdtWallet || usdtBep20Wallet ? (
                      <div className="space-y-2">
                        {usdtWallet && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase opacity-60">TRC20 (TRON)</p>
                              <code className="block truncate text-[11px] font-semibold" dir="ltr">
                                {usdtWallet}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(usdtWallet)
                                setWalletCopied(true)
                                setTimeout(() => setWalletCopied(false), 1800)
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-bold text-[var(--accent-foreground)]"
                            >
                              {walletCopied ? <Check size={12} /> : <Copy size={12} />}
                              <span>{walletCopied ? t(lang, 'walletCopied') : t(lang, 'copyWallet')}</span>
                            </button>
                          </div>
                        )}
                        {usdtBep20Wallet && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase opacity-60">BEP20 (BNB Chain)</p>
                              <code className="block truncate text-[11px] font-semibold" dir="ltr">
                                {usdtBep20Wallet}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(usdtBep20Wallet)
                                setWalletCopied(true)
                                setTimeout(() => setWalletCopied(false), 1800)
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-bold text-[var(--accent-foreground)]"
                            >
                              {walletCopied ? <Check size={12} /> : <Copy size={12} />}
                              <span>{walletCopied ? t(lang, 'walletCopied') : t(lang, 'copyWallet')}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2 text-[11px] leading-relaxed opacity-85">
                        {t(lang, 'walletNotSetNote')}
                      </p>
                    )}
                  </div>
                )}

                {step2Tab === 'link' && paymentStep.paymentLinkUrl && (
                  <div className="mt-3 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span>{t(lang, 'depositShort')}</span>
                      <bdi dir="ltr" className="text-base text-[var(--ring)]">
                        {paymentStep.depositFormatted}
                      </bdi>
                    </div>
                    <a
                      href={paymentStep.paymentLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-center text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95"
                    >
                      <span>{t(lang, 'openPaymentLink')}</span>
                      <ExternalLink size={14} />
                    </a>
                  </div>
                )}

                <p className="mt-2.5 text-center text-[10px] opacity-65">
                  {t(lang, 'otherGatewaysNote')}
                </p>
              </div>

              {/* 2. Attach Receipt / Transaction ID */}
              <div className="space-y-3 rounded-2xl border border-[var(--border)] p-4 text-xs">
                <p className="font-bold uppercase tracking-wider">{t(lang, 'stepReceiptTitle')}</p>

                <label className="block">
                  <span className="mb-1 block font-semibold opacity-75">
                    {t(lang, 'receiptInputLabel')}
                  </span>
                  <div className="flex gap-2">
                    <input
                      dir="ltr"
                      value={receiptRef}
                      onChange={(e) => {
                        setReceiptRef(e.target.value)
                        setTxVerifyResult(null)
                      }}
                      placeholder={t(lang, 'receiptInputPlaceholder')}
                      className="min-w-0 flex-1 text-left"
                    />
                    {/^[a-fA-F0-9]{64}$/.test(receiptRef.trim().replace(/^0x/i, '')) && (
                      <button
                        type="button"
                        disabled={verifyingTx}
                        onClick={async () => {
                          if (!paymentStep) return
                          setVerifyingTx(true)
                          setTxVerifyResult(null)
                          try {
                            const r = await fetch('/api/public/booking/receipt', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                refCode: paymentStep.refCode,
                                brandName,
                                operatorWhatsApp,
                                itemName: item.name,
                                variantLabel: selectedVariant?.label[lang] || selectedVariant?.label.en,
                                customerName: form.name,
                                customerPhone: form.phone,
                                startDate: form.date,
                                startTime: form.time,
                                depositFormatted: paymentStep.depositFormatted,
                                totalFormatted: paymentStep.totalFormatted,
                                currency: item.currency,
                                paymentReference: receiptRef.trim(),
                                receiptFileName: [receiptFileName, kycFileName ? `KYC:${kycFileName}` : ''].filter(Boolean).join(', ') || undefined,
                                extraInfo: combinedExtraInfo || undefined,
                                aiChatSummary: aiSummaryText || undefined,
                              }),
                            })
                            const j = await r.json().catch(() => null)
                            if (j?.data?.onChainVerified) {
                              onSlotLocked(item.id, selectedVariantId, 'locked', paymentStep.refCode)
                              setTxVerifyResult({
                                ok: true,
                                text:
                                  lang === 'ru'
                                    ? `✅ Блокчейн TRON подтвердил перевод (${j.data.onChainUsdt} USDT)! Слот закреплён.`
                                    : lang === 'ar'
                                    ? `✅ تم التحقق عبر بلوكتشين TRON (${j.data.onChainUsdt} USDT)! تم قفل الموعد.`
                                    : `✅ TRON Blockchain verified (${j.data.onChainUsdt} USDT)! Slot locked.`,
                              })
                            } else {
                              setTxVerifyResult({
                                ok: false,
                                text:
                                  lang === 'ru'
                                    ? 'Транзакция ещё не найдена на кошельке оператора — отправлена на ручную проверку.'
                                    : lang === 'ar'
                                    ? 'لم يتم العثور على المعاملة بعد على محفظة المشغّل — تم إرسالها للمراجعة.'
                                    : 'Transaction not yet matched to operator wallet — sent for manual check.',
                              })
                            }
                          } finally {
                            setVerifyingTx(false)
                          }
                        }}
                        className="btn-gold-luxury shrink-0 rounded-xl px-3 text-[11px] font-extrabold"
                      >
                        {verifyingTx ? '•••' : 'Verify TXID'}
                      </button>
                    )}
                  </div>
                  {txVerifyResult && (
                    <p
                      className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        txVerifyResult.ok ? 'bg-emerald-500/15 text-emerald-700' : 'bg-amber-500/15 text-amber-800'
                      }`}
                    >
                      {txVerifyResult.text}
                    </p>
                  )}
                </label>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--ring)]/60 bg-[var(--muted)]/60 px-3 py-3 text-center font-semibold transition hover:border-[var(--ring)]">
                  {receiptFileName ? (
                    <>
                      <FileCheck2 size={16} className="text-emerald-500" />
                      <span className="truncate text-emerald-500">
                        {t(lang, 'receiptFileAttached')} {receiptFileName}
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload size={15} className="text-[var(--ring)]" />
                      <span>{t(lang, 'receiptFileLabel')}</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setReceiptFileName(f.name)
                    }}
                  />
                </label>

                {aiSummaryText && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{t(lang, 'aiHistoryBadge')}</span>
                  </div>
                )}
              </div>

              {/* 3. Golden QR Boarding Pass / Voucher + KYC Passport / Driving License Upload */}
              <div className="space-y-3 rounded-2xl border-2 border-[var(--ring)]/40 bg-[var(--muted)]/50 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-[var(--ring)]">
                    <QrCode size={16} />
                    <span>
                      {lang === 'ru'
                        ? 'Золотой QR-Ваучер и Документы'
                        : lang === 'ar'
                        ? 'قسيمة QR الذهبية والمستندات'
                        : 'Golden QR Voucher & KYC Upload'}
                    </span>
                  </div>
                  <span className="rounded-full bg-[#17140f] px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    <bdi dir="ltr">#{paymentStep.refCode}</bdi>
                  </span>
                </div>

                <div className="flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--card-solid)] p-3">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-2 border-[#d4a44c] bg-[#17140f] p-1.5">
                    <svg viewBox="0 0 70 70" className="h-full w-full fill-amber-300">
                      <rect x="4" y="4" width="18" height="18" rx="2" />
                      <rect x="8" y="8" width="10" height="10" className="fill-[#17140f]" />
                      <rect x="10" y="10" width="6" height="6" />
                      <rect x="48" y="4" width="18" height="18" rx="2" />
                      <rect x="52" y="8" width="10" height="10" className="fill-[#17140f]" />
                      <rect x="54" y="10" width="6" height="6" />
                      <rect x="4" y="48" width="18" height="18" rx="2" />
                      <rect x="8" y="52" width="10" height="10" className="fill-[#17140f]" />
                      <rect x="10" y="54" width="6" height="6" />
                      <rect x="28" y="8" width="6" height="6" />
                      <rect x="38" y="14" width="6" height="6" />
                      <rect x="26" y="26" width="18" height="18" rx="2" />
                      <rect x="30" y="30" width="10" height="10" className="fill-[#17140f]" />
                      <rect x="33" y="33" width="4" height="4" />
                      <rect x="8" y="28" width="10" height="6" />
                      <rect x="50" y="30" width="12" height="6" />
                      <rect x="30" y="50" width="8" height="12" />
                      <rect x="46" y="48" width="16" height="16" rx="2" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-serif-display text-base font-bold">{item.name}</p>
                    <p className="text-[11px] opacity-75">
                      <bdi dir="ltr">{form.date}</bdi> · <bdi dir="ltr">{form.time}</bdi> · {market.city[lang]} (
                      <bdi dir="ltr">{market.airport}</bdi>)
                    </p>
                    <p className="text-[11px] font-bold text-emerald-700">
                      {lang === 'ru'
                        ? 'Депозит 20%: '
                        : lang === 'ar'
                        ? 'العربون 20%: '
                        : '20% Deposit: '}
                      <bdi dir="ltr">{paymentStep.depositFormatted}</bdi>
                    </p>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--ring)]/60 bg-[var(--card-solid)] px-3 py-2.5 text-center font-semibold transition hover:border-[var(--ring)]">
                  {kycFileName ? (
                    <>
                      <FileCheck2 size={15} className="text-emerald-600" />
                      <span className="truncate text-emerald-700">{kycFileName}</span>
                    </>
                  ) : (
                    <>
                      <Upload size={14} className="text-[var(--ring)]" />
                      <span>
                        {lang === 'ru'
                          ? '📸 Загрузить паспорт / водительские права (KYC)'
                          : lang === 'ar'
                          ? '📸 رفع جواز السفر / رخصة القيادة (اختياري)'
                          : '📸 Upload Passport / Driving License (Fast-Track KYC)'}
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setKycFileName(f.name)
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Pinned Step 2 Action Footer */}
            <div className="shrink-0 space-y-2 border-t border-[var(--border)] bg-[var(--card)] px-5 py-3.5">
              <button
                type="button"
                onClick={handleConfirmAndOpenWhatsApp}
                className="w-full rounded-full bg-[#25D366] py-3.5 text-center text-xs font-bold uppercase tracking-wider text-[#052110] transition hover:opacity-95"
              >
                {submittedConfirmation ? '✅ ' : '💬 '}
                {t(lang, 'confirmAndSendWa')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full border border-[var(--border)] py-2.5 text-xs font-bold uppercase tracking-wider"
              >
                {t(lang, 'doneClose')}
              </button>
            </div>
          </div>
        ) : (
          /* STEP 1: Client Info + Color/Unit Picker + Transparent Deposit Breakdown */
          <form onSubmit={handleStep1Submit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-4">
              {/* Multi-Color / Multi-Unit Selector */}
              {item.variants.length > 0 && (
                <div className="mb-4">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'selectVariant')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {item.variants.map((v) => {
                      const open = isVariantOpen(v.id)
                      const active = selectedVariantId === v.id
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={!open}
                          onClick={() => setSelectedVariantId(v.id)}
                          className={
                            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ' +
                            (!open
                              ? 'cursor-not-allowed border-[var(--border)] opacity-45 line-through'
                              : active
                              ? 'border-[var(--ring)] bg-[var(--muted)] ring-2 ring-[var(--ring)]/40'
                              : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--ring)]')
                          }
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/25"
                            style={{ backgroundColor: v.colorHex }}
                          />
                          <span>{v.label[lang]}</span>
                          <span className="text-[10px] opacity-70">
                            ({open ? t(lang, 'availableShort') : t(lang, 'bookedShort')})
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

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

                {availableUpsells.length > 0 && (
                  <div className="col-span-2 space-y-1.5 pt-1">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-75">
                      <Gift size={13} className="text-[var(--ring)]" />
                      <span>
                        {lang === 'ru'
                          ? 'Дополнительные VIP услуги'
                          : lang === 'ar'
                          ? 'خدمات VIP إضافية متاحة'
                          : 'Optional VIP Add-Ons'}
                      </span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {availableUpsells.map((u) => {
                        const checked = pickedUpsellIds.includes(u.id)
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() =>
                              setPickedUpsellIds((prev) =>
                                prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                              )
                            }
                            className={
                              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ' +
                              (checked
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--ring)]')
                            }
                          >
                            <span>{checked ? '✓' : '+'}</span>
                            <span>{u.name[lang]}</span>
                            <span className="text-[10px] opacity-80">
                              (<bdi dir="ltr">{u.priceLabel}</bdi>)
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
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

              {(onlineEnabled || paymentLinkUrl) && (
                <div className="mt-4">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider opacity-75">
                    {t(lang, 'paymentMethodLabel')}
                  </span>
                  <div className="space-y-2">
                    {onlineEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('deposit_online')}
                        className={
                          'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ' +
                          (paymentMethod === 'deposit_online'
                            ? 'border-[var(--ring)] bg-[var(--muted)] ring-2 ring-[var(--ring)]/40'
                            : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--ring)]')
                        }
                      >
                        <CreditCard size={18} className="shrink-0 text-[var(--ring)]" />
                        <span className="min-w-0">
                          <span className="block text-sm font-bold">{t(lang, 'payByCard')}</span>
                          <span className="block text-[11px] opacity-65">{t(lang, 'payByCardSub')}</span>
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('payment_link_hold')}
                      className={
                        'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ' +
                        (paymentMethod === 'payment_link_hold'
                          ? 'border-[var(--ring)] bg-[var(--muted)] ring-2 ring-[var(--ring)]/40'
                          : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--ring)]')
                      }
                    >
                      <Link2 size={18} className="shrink-0 text-[var(--ring)]" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold">{t(lang, 'payOperatorLink')}</span>
                        <span className="block text-[11px] opacity-65">{t(lang, 'payOperatorLinkSub')}</span>
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {aiSummaryText && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>{t(lang, 'aiHistoryBadge')}</span>
                </div>
              )}
            </div>

            {/* Pinned Step 1 Action Bar */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--card)] px-5 py-3.5">
              {error && (
                <p className="mb-2.5 rounded-xl border border-red-400/40 bg-red-500/10 p-2.5 text-xs leading-relaxed text-red-500">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[var(--accent)] py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95 disabled:opacity-60 sm:text-sm"
              >
                {loading ? t(lang, 'processing') : t(lang, 'proceedToPayment')}
              </button>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-center text-[11px] opacity-65">
                <ShieldCheck size={13} className="shrink-0 text-[var(--ring)]" />
                <span>{t(lang, 'antiFakeBadge')}</span>
                <span>·</span>
                <a
                  href={`/legal/terms?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {lang === 'ru' ? 'Условия' : lang === 'ar' ? 'الشروط' : 'Terms'}
                </a>
                <span>·</span>
                <a
                  href={`/legal/refund?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {lang === 'ru' ? 'Возврат (24ч)' : lang === 'ar' ? 'الاسترداد' : '24h Refund Policy'}
                </a>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
