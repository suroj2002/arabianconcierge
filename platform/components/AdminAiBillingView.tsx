'use client'

import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  CreditCard,
  Gift,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import type { Lang } from '@/lib/i18n-ui'
import type { NicheId } from '@/lib/types/database'
import {
  VOICE_TOPUP_PACKAGES,
  loadSandboxState,
  resetSandboxState,
  saveSandboxState,
  type SandboxState,
  type VoiceTierId,
} from '@/lib/sandbox-store'
import {
  DEFAULT_VOICE_COST_PROFILES,
  computePackageUnitEconomics,
  type VoiceCostProfile,
} from '@/lib/saas-pricing'

interface AdminAiBillingViewProps {
  lang: Lang
  niche: NicheId
  onNotify?: (msg: string) => void
}

const LABELS = {
  en: {
    sandboxBadge: 'Isolated Self-Test Mode · Visible only in your browser',
    localBadge: 'Dedicated Local Server Ready',
    lowAlertTitle: 'Voice AI balance is running low',
    lowAlertOk: 'Voice AI balance is healthy',
    leftLabel: 'Remaining Voice Minutes',
    daysLabel: 'Estimated Days Left',
    dailyAvg: 'avg/day',
    tokensLabel: 'AI Chat & Knowledge Tokens',
    usedLabel: 'used',
    totalPack: 'Total balance',
    tierTitle: 'Voice AI Engine (1-Click Switch)',
    tierSub: 'Both engines share your exact fleet prices and strict knowledge base.',
    hybridLabel: 'Hybrid protection (auto-switch to Google Eco if VIP limit hits)',
    vipTitle: 'Ultra-Human VIP',
    vipPrice: '~$0.10 / min',
    vipDesc: 'ElevenLabs Flash v2.5 + Deepgram Nova-3 — natural human cadence, pauses, and optional voice cloning.',
    ecoTitle: 'Google Eco AI',
    ecoPrice: '~$0.02 / min',
    ecoDesc: 'Google Gemini Live Native Audio — ultra-fast, accurate, and 5× more economical for high call volume.',
    active: 'Active now',
    clickSelect: 'Click to activate',
    topupTitle: 'Top Up Voice Minutes (Instant Activation)',
    topupSub: 'Minutes unlock automatically within seconds after payment confirmation.',
    autoTopup: 'Auto top-up when below 30 min',
    addPack: 'Add minutes (Test)',
    packPopular: 'Most Popular',
    packSeason: 'VIP Season',
    packQuick: 'Quick Pack',
    packQuickDesc: 'Fast top-up through month end',
    packPopDesc: 'Balanced monthly volume · ~250 calls',
    packSeaDesc: 'Peak season & 24/7 volume',
    upsellsTitle: 'Verified Upsells (ON / OFF)',
    upsellsSub: 'AI only mentions services switched ON. Switched OFF items are never offered.',
    onHint: 'AI may offer this',
    offHint: 'Hidden from AI',
    kbTitle: 'Strict Knowledge Base Rules',
    kbSub: 'Zero-hallucination guardrail: unknown requests transfer straight to your manager.',
    addRulePlaceholder: 'Add a new rule (e.g., Minimum driver age is 21)...',
    addRuleBtn: 'Add Rule',
    sysTitle: 'Automated Operations & Protections',
    sys1Title: 'WhatsApp 15-min Auto-Reminder',
    sys1Desc: 'Unpaid holds receive one gentle WhatsApp payment link before auto-release.',
    sys2Title: 'Calendar & Telegram 1-Click Sync',
    sys2Desc: 'Mark a unit busy from Telegram or calendar to prevent double bookings.',
    sys3Title: 'Anti-Bot & Fraud Drain Shield',
    sys3Desc: 'Max 2 outbound test calls per phone number daily + 10s silence auto-hangup.',
    resetBtn: 'Reset Sandbox',
    toastTopup: (m: number, p: number) => `Added +${m} minutes ($${p}) in your isolated sandbox!`,
    toastTier: (t: string) => `Switched active voice engine to ${t}`,
  },
  ru: {
    sandboxBadge: 'Изолированный тест · Виден только в вашем браузере',
    localBadge: 'Готово к установке на ваш локальный сервер',
    lowAlertTitle: 'Баланс голосового AI заканчивается',
    lowAlertOk: 'Баланс голосового AI в норме',
    leftLabel: 'Остаток голосовых минут',
    daysLabel: 'Хватит примерно на',
    dailyAvg: 'мин/день',
    tokensLabel: 'Токены AI-чата и базы знаний',
    usedLabel: 'израсходовано',
    totalPack: 'Всего минут',
    tierTitle: 'Движок голосового AI (1 клик)',
    tierSub: 'Оба движка используют единые цены флота и строгую базу знаний.',
    hybridLabel: 'Гибридная защита (переход на Google Eco при исчерпании VIP)',
    vipTitle: 'Ultra-Human VIP',
    vipPrice: '~$0.10 / мин',
    vipDesc: 'ElevenLabs Flash v2.5 + Deepgram Nova-3 — максимально живой голос и интонации (доступно клонирование).',
    ecoTitle: 'Google Eco AI',
    ecoPrice: '~$0.02 / мин',
    ecoDesc: 'Google Gemini Live Native Audio — быстро, точно и в 5 раз экономичнее для большого потока звонков.',
    active: 'Активен сейчас',
    clickSelect: 'Нажмите для выбора',
    topupTitle: 'Докупить минуты (Мгновенное подключение)',
    topupSub: 'Минуты активируются автоматически сразу после подтверждения оплаты.',
    autoTopup: 'Авто-пополнение при остатке < 30 мин',
    addPack: 'Добавить минуты (Тест)',
    packPopular: 'Популярный',
    packSeason: 'VIP Сезон',
    packQuick: 'Быстрый пакет',
    packQuickDesc: 'Запас до конца месяца',
    packPopDesc: 'Оптимально на месяц · ~250 звонков',
    packSeaDesc: 'Пиковый сезон и работа 24/7',
    upsellsTitle: 'Доп. услуги (ВКЛ / ВЫКЛ)',
    upsellsSub: 'AI предлагает только включённые (ВКЛ) услуги. Выключенные никогда не упоминает.',
    onHint: 'AI может предлагать',
    offHint: 'Скрыто от AI',
    kbTitle: 'Строгая база знаний AI',
    kbSub: 'Без выдумок: неизвестные условия AI передаёт вашему менеджеру.',
    addRulePlaceholder: 'Добавить правило (например: Мин. возраст водителя 21 год)...',
    addRuleBtn: 'Добавить',
    sysTitle: 'Автоматизация и защита системы',
    sys1Title: 'WhatsApp авто-напоминание (15 мин)',
    sys1Desc: 'Если депозит не оплачен, клиент получает одно напоминание со ссылкой.',
    sys2Title: 'Синхронизация календаря и Telegram',
    sys2Desc: 'Отмечайте занятость в 1 клик, чтобы исключить двойные брони.',
    sys3Title: 'Защита от ботов и скликивания',
    sys3Desc: 'Лимит 2 тестовых звонка на номер в день + автосброс при 10с тишины.',
    resetBtn: 'Сбросить тест',
    toastTopup: (m: number, p: number) => `Добавлено +${m} минут ($${p}) в вашей изолированной песочнице!`,
    toastTier: (t: string) => `Активный голосовой движок переключён на ${t}`,
  },
  ar: {
    sandboxBadge: 'وضع اختبار معزول · يظهر في متصفحك فقط',
    localBadge: 'جاهز للعمل على خادمك المحلي الخاص',
    lowAlertTitle: 'رصيد المكالمات الصوتية للذكاء الاصطناعي منخفض',
    lowAlertOk: 'رصيد المكالمات الصوتية ممتاز',
    leftLabel: 'الدقائق الصوتية المتبقية',
    daysLabel: 'الأيام المقدّرة المتبقية',
    dailyAvg: 'دقيقة/يوم',
    tokensLabel: 'رموز محادثة الذكاء الاصطناعي',
    usedLabel: 'مستخدم',
    totalPack: 'إجمالي الرصيد',
    tierTitle: 'محرك الصوت للذكاء الاصطناعي (نقرة واحدة)',
    tierSub: 'يعمل كلا المحركين بنفس أسعار الأسطول وقاعدة المعرفة الصارمة.',
    hybridLabel: 'حماية هجينة (تحويل تلقائي إلى Google Eco عند نفاد باقة VIP)',
    vipTitle: 'Ultra-Human VIP',
    vipPrice: '~$0.10 / دقيقة',
    vipDesc: 'ElevenLabs Flash v2.5 + Deepgram Nova-3 — صوت بشري طبيعي جداً مع إمكانية استنساخ الصوت.',
    ecoTitle: 'Google Eco AI',
    ecoPrice: '~$0.02 / دقيقة',
    ecoDesc: 'Google Gemini Live Native Audio — سريع ودقيق وأوفر بـ 5 مرات لعدد المكالمات الكبير.',
    active: 'مفعّل الآن',
    clickSelect: 'اضغط للتفعيل',
    topupTitle: 'شحن دقائق إضافية (تفعيل فوري)',
    topupSub: 'تُفعّل الدقائق تلقائياً خلال ثوانٍ بعد تأكيد الدفع.',
    autoTopup: 'شحن تلقائي عند أقل من 30 دقيقة',
    addPack: 'إضافة دقائق (تجربة)',
    packPopular: 'الأكثر طلباً',
    packSeason: 'موسم VIP',
    packQuick: 'باقة سريعة',
    packQuickDesc: 'رصيد سريع حتى نهاية الشهر',
    packPopDesc: 'حجم شهري مثالي · ~250 مكالمة',
    packSeaDesc: 'للمواسم العالية والعمل 24/7',
    upsellsTitle: 'الخدمات الإضافية المتاحة (تشغيل / إيقاف)',
    upsellsSub: 'يعرض الذكاء الاصطناعي الخدمات المفعّلة فقط ولا يذكر الخدمات المتوقفة أبداً.',
    onHint: 'يمكن للـ AI اقتراحها',
    offHint: 'مخفية عن الـ AI',
    kbTitle: 'قواعد قاعدة المعرفة الصارمة',
    kbSub: 'دون تخمين: الأسئلة غير المدرجة تُحوّل مباشرة إلى مديرك.',
    addRulePlaceholder: 'أضف قاعدة جديدة (مثال: الحد الأدنى للعمر 21 سنة)...',
    addRuleBtn: 'إضافة',
    sysTitle: 'الأتمتة وحماية النظام',
    sys1Title: 'تذكير واتساب التلقائي (15 دقيقة)',
    sys1Desc: 'تُرسل رسالة تذكير لطيفة واحدة مع رابط الدفع قبل إلغاء الحجز المؤقت.',
    sys2Title: 'مزامنة التقويم وتيليجرام بنقرة واحدة',
    sys2Desc: 'حدّث التوفر من تيليجرام أو التقويم لمنع الحجز المزدوج.',
    sys3Title: 'حماية ضد البوتات والاستنزاف',
    sys3Desc: 'حد أقصى مكالمتان تجريبيتان يومياً لكل رقم + إنهاء تلقائي بعد 10 ثوانٍ صمت.',
    resetBtn: 'إعادة ضبط التجربة',
    toastTopup: (m: number, p: number) => `تمت إضافة +${m} دقيقة ($${p}) في بيئة التجربة المعزولة!`,
    toastTier: (t: string) => `تم تغيير محرك الصوت إلى ${t}`,
  },
}

export default function AdminAiBillingView({ lang, niche, onNotify }: AdminAiBillingViewProps) {
  const L = LABELS[lang]
  const [state, setState] = useState<SandboxState | null>(null)
  const [newRule, setNewRule] = useState('')
  const [isVisitorSandbox, setIsVisitorSandbox] = useState(false)
  const [liveCheckoutLinks, setLiveCheckoutLinks] = useState<Record<string, string | null>>({})
  const [platformUsdtWallet, setPlatformUsdtWallet] = useState<string | null>(null)
  const [checkoutPkg, setCheckoutPkg] = useState<{
    id: string
    minutes: number
    priceUsd: number
  } | null>(null)
  const [usdtTxid, setUsdtTxid] = useState('')
  const [verifyingUsdt, setVerifyingUsdt] = useState(false)
  const [checkoutFeedback, setCheckoutFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  )
  const [copiedWallet, setCopiedWallet] = useState(false)
  const [calcProfile, setCalcProfile] = useState<'vip' | 'eco'>('vip')
  const [costProfiles, setCostProfiles] = useState<Record<'vip' | 'eco', VoiceCostProfile>>(
    DEFAULT_VOICE_COST_PROFILES
  )

  useEffect(() => {
    const initial = loadSandboxState()
    const visitorMode =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('sandbox') === '1'
    setIsVisitorSandbox(visitorMode)

    if (visitorMode) {
      setState(initial)
      return
    }

    setState(initial)
    fetch('/api/admin/billing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.success || !j?.data) return
        if (j.data.checkoutLinks) setLiveCheckoutLinks(j.data.checkoutLinks)
        if (j.data.platformUsdtWallet) setPlatformUsdtWallet(j.data.platformUsdtWallet)
        if (j.data.balance) {
          const b = j.data.balance
          const synced: SandboxState = {
            ...initial,
            totalMinutes: Number(b.totalMinutes || 0),
            usedMinutes: Number(b.usedMinutes || 0),
            dailyAvgMinutes: Number(b.dailyAvgMinutes || 0),
            chatTokensUsed: Number(b.usedChatTokens || 0),
            chatTokensRemaining: 0,
          }
          setState(synced)
          saveSandboxState(synced)
        }
      })
      .catch(() => {})
  }, [])

  if (!state) return null

  const minutesLeft = Math.max(0, state.totalMinutes - state.usedMinutes)
  const pctLeft = state.totalMinutes > 0 ? Math.min(100, Math.round((minutesLeft / state.totalMinutes) * 100)) : 0
  const daysLeft =
    minutesLeft === 0
      ? 0
      : state.dailyAvgMinutes > 0
      ? Math.round(minutesLeft / state.dailyAvgMinutes)
      : minutesLeft
  const isLow = minutesLeft === 0 || (state.dailyAvgMinutes > 0 && daysLeft < 7)
  const upsells = state.upsellsByNiche[niche] || state.upsellsByNiche.yacht

  const update = (next: SandboxState) => {
    setState(next)
    saveSandboxState(next)
  }

  const handleSelectTier = (tier: VoiceTierId) => {
    update({ ...state, voiceTier: tier })
    onNotify?.(L.toastTier(tier === 'vip' ? L.vipTitle : L.ecoTitle))
  }

  const handleTopup = (pkgId: string, minutes: number, priceUsd: number) => {
    if (isVisitorSandbox) {
      update({ ...state, totalMinutes: state.totalMinutes + minutes })
      onNotify?.(L.toastTopup(minutes, priceUsd))
      return
    }
    setCheckoutFeedback(null)
    setUsdtTxid('')
    setCheckoutPkg({ id: pkgId, minutes, priceUsd })
  }

  async function verifyUsdtPackageTopup(e: React.FormEvent) {
    e.preventDefault()
    if (!checkoutPkg || !usdtTxid.trim()) return
    setVerifyingUsdt(true)
    setCheckoutFeedback(null)
    try {
      const res = await fetch('/api/billing/usdt-topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: checkoutPkg.id,
          txid: usdtTxid.trim(),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        setCheckoutFeedback({
          ok: false,
          text: json?.error || 'Could not verify transaction yet.',
        })
        return
      }
      const b = json.data?.balance
      if (b && state) {
        const next: SandboxState = {
          ...state,
          totalMinutes: Number(b.totalMinutes || state.totalMinutes + checkoutPkg.minutes),
          usedMinutes: Number(b.usedMinutes || state.usedMinutes),
          dailyAvgMinutes: Number(b.dailyAvgMinutes || state.dailyAvgMinutes),
        }
        update(next)
      }
      setCheckoutFeedback({
        ok: true,
        text:
          lang === 'ru'
            ? `✅ Оплата подтверждена! Начислено +${checkoutPkg.minutes} мин.`
            : lang === 'ar'
            ? `✅ تم تأكيد الدفع وإضافة +${checkoutPkg.minutes} دقيقة فوراً!`
            : `✅ Payment verified on-chain! +${checkoutPkg.minutes} minutes unlocked.`,
      })
      setUsdtTxid('')
      onNotify?.(`+${checkoutPkg.minutes} min unlocked!`)
    } finally {
      setVerifyingUsdt(false)
    }
  }

  const handleToggleUpsell = (id: string) => {
    const nextUpsells = upsells.map((u) => (u.id === id ? { ...u, enabled: !u.enabled } : u))
    update({
      ...state,
      upsellsByNiche: {
        ...state.upsellsByNiche,
        [niche]: nextUpsells,
      },
    })
  }

  const handleAddRule = () => {
    const text = newRule.trim()
    if (!text) return
    update({
      ...state,
      knowledgeRules: [
        {
          id: `rule-${Date.now()}`,
          title: { en: text.slice(0, 42), ru: text.slice(0, 42), ar: text.slice(0, 42) },
          body: { en: text, ru: text, ar: text },
        },
        ...state.knowledgeRules,
      ],
    })
    setNewRule('')
  }

  const handleReset = () => {
    const fresh = resetSandboxState()
    setState(fresh)
  }

  return (
    <section className="mt-6 space-y-6">
      {/* Privacy & Security Banner */}
      <div className="luxury-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-bold text-emerald-700">
            <ShieldCheck size={14} />
            <span>{L.sandboxBadge}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)] px-3 py-1 font-bold">
            <Lock size={13} className="text-[var(--ring)]" />
            <span>{L.localBadge}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1 font-semibold opacity-75 transition hover:opacity-100"
        >
          <RotateCcw size={12} />
          <span>{L.resetBtn}</span>
        </button>
      </div>

      {/* Low Balance Forecast Alert */}
      <div
        className={
          'flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 p-5 ' +
          (isLow
            ? 'border-amber-400/70 bg-amber-50 text-amber-950'
            : 'border-emerald-400/60 bg-emerald-50 text-emerald-950')
        }
      >
        <div className="flex items-start gap-3">
          {isLow ? (
            <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-600" />
          )}
          <div>
            <p className="text-sm font-extrabold">{isLow ? L.lowAlertTitle : L.lowAlertOk}</p>
            <p className="mt-0.5 text-xs opacity-85">
              <bdi dir="ltr">{minutesLeft}</bdi> min · <bdi dir="ltr">{state.dailyAvgMinutes}</bdi> {L.dailyAvg} ·{' '}
              <strong>
                ~<bdi dir="ltr">{daysLeft}</bdi> {L.daysLabel}
              </strong>
            </p>
          </div>
        </div>
        <a
          href="#ai-topup-packs"
          className="btn-gold-luxury rounded-full px-4 py-2 text-xs font-extrabold"
        >
          + {L.topupTitle.split('(')[0].trim()}
        </a>
      </div>

      {/* Live Usage KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="luxury-panel p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-65">{L.leftLabel}</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold">
              <bdi dir="ltr">{minutesLeft}</bdi> <span className="text-sm font-semibold opacity-60">min</span>
            </span>
            <span
              className={
                'rounded-full px-2.5 py-0.5 text-xs font-extrabold ' +
                (isLow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')
              }
            >
              <bdi dir="ltr">{pctLeft}%</bdi>
            </span>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--muted)]">
            <div
              className={
                'h-full rounded-full transition-all duration-500 ' +
                (isLow
                  ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400')
              }
              style={{ width: `${pctLeft}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] opacity-65">
            {L.totalPack}: <bdi dir="ltr">{state.totalMinutes}</bdi> min · {L.usedLabel}:{' '}
            <bdi dir="ltr">{state.usedMinutes}</bdi> min
          </p>
        </div>

        <div className="luxury-panel p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-65">{L.daysLabel}</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold">
              ~<bdi dir="ltr">{daysLeft}</bdi>
            </span>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800">
              <bdi dir="ltr">{state.dailyAvgMinutes}</bdi> {L.dailyAvg}
            </span>
          </div>
          <p className="mt-3 text-[11px] opacity-70">
            {lang === 'ru'
              ? 'Прогноз по среднему расходу за последние 7 дней.'
              : lang === 'ar'
              ? 'تقدير بناءً على متوسط الاستخدام خلال آخر 7 أيام.'
              : 'Calculated from your trailing 7-day average call duration.'}
          </p>
        </div>

        <div className="luxury-panel p-5 sm:col-span-2 lg:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-65">{L.tokensLabel}</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold">
              <bdi dir="ltr">{state.chatTokensRemaining.toLocaleString()}</bdi>
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
              {L.active}
            </span>
          </div>
          <p className="mt-3 text-[11px] opacity-65">
            {L.usedLabel}: <bdi dir="ltr">{state.chatTokensUsed.toLocaleString()}</bdi>
          </p>
        </div>
      </div>

      {/* 2-Tier Voice AI Engine Switcher */}
      <div className="luxury-panel space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-display flex items-center gap-2 text-2xl font-bold">
              <Cpu size={19} className="text-[var(--ring)]" />
              <span>{L.tierTitle}</span>
            </h3>
            <p className="text-xs opacity-70">{L.tierSub}</p>
          </div>
          <button
            type="button"
            onClick={() => update({ ...state, hybridFallback: !state.hybridFallback })}
            className={
              'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ' +
              (state.hybridFallback
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700'
                : 'border-[var(--border)] opacity-70')
            }
          >
            <Zap size={13} />
            <span>{L.hybridLabel}</span>
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <button
            type="button"
            onClick={() => handleSelectTier('vip')}
            className={
              'rounded-3xl p-5 text-start transition ' +
              (state.voiceTier === 'vip'
                ? 'border-2 border-[var(--ring)] bg-[var(--ring)]/10 shadow-sm'
                : 'border border-[var(--border)] bg-[var(--card-solid)] hover:border-[var(--ring)]')
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold">👑 {L.vipTitle}</span>
              <span className="rounded-full bg-[#17140f] px-3 py-0.5 text-xs font-extrabold text-amber-300">
                <bdi dir="ltr">{L.vipPrice}</bdi>
              </span>
            </div>
            <p className="mt-2 text-xs opacity-75">{L.vipDesc}</p>
            <p className="mt-3 text-[11px] font-bold text-emerald-700">
              {state.voiceTier === 'vip' ? `✓ ${L.active}` : L.clickSelect}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTier('eco')}
            className={
              'rounded-3xl p-5 text-start transition ' +
              (state.voiceTier === 'eco'
                ? 'border-2 border-emerald-500 bg-emerald-500/10 shadow-sm'
                : 'border border-[var(--border)] bg-[var(--card-solid)] hover:border-emerald-500')
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold">⚡ {L.ecoTitle}</span>
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-extrabold text-emerald-800">
                <bdi dir="ltr">{L.ecoPrice}</bdi>
              </span>
            </div>
            <p className="mt-2 text-xs opacity-75">{L.ecoDesc}</p>
            <p className="mt-3 text-[11px] font-bold text-emerald-700">
              {state.voiceTier === 'eco' ? `✓ ${L.active}` : L.clickSelect}
            </p>
          </button>
        </div>
      </div>

      {/* Clean Top-Up Packages — Retail Prices Only */}
      <div id="ai-topup-packs" className="luxury-panel scroll-mt-24 space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-display flex items-center gap-2 text-2xl font-bold">
              <Sparkles size={19} className="text-[var(--ring)]" />
              <span>{L.topupTitle}</span>
            </h3>
            <p className="text-xs opacity-70">{L.topupSub}</p>
          </div>
          <button
            type="button"
            onClick={() => update({ ...state, autoTopup: !state.autoTopup })}
            className={
              'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ' +
              (state.autoTopup
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700'
                : 'border-[var(--border)] opacity-70')
            }
          >
            <span>{state.autoTopup ? '●' : '○'}</span>
            <span>{L.autoTopup}</span>
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {VOICE_TOPUP_PACKAGES.map((pkg) => {
            const isPopular = pkg.badge === 'popular'
            const title =
              pkg.id === 'pack_100' ? L.packQuick : pkg.id === 'pack_500' ? L.packPopular : L.packSeason
            const desc =
              pkg.id === 'pack_100'
                ? L.packQuickDesc
                : pkg.id === 'pack_500'
                ? L.packPopDesc
                : L.packSeaDesc
            return (
              <div
                key={pkg.id}
                className={
                  'flex flex-col justify-between gap-4 rounded-3xl p-5 ' +
                  (isPopular
                    ? 'border-2 border-[var(--ring)] bg-[var(--ring)]/5 shadow-sm'
                    : 'border border-[var(--border)] bg-[var(--card-solid)]')
                }
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ring)]">
                      {title}
                    </span>
                    {pkg.discountLabel && (
                      <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                        {pkg.discountLabel}
                      </span>
                    )}
                  </div>
                  <p className="font-serif-display mt-1 text-3xl font-bold">
                    +<bdi dir="ltr">{pkg.minutes.toLocaleString()}</bdi> min
                  </p>
                  <p className="mt-2 text-2xl font-extrabold">
                    <bdi dir="ltr">${pkg.priceUsd}</bdi>
                  </p>
                  <p className="mt-1 text-[11px] opacity-65">{desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTopup(pkg.id, pkg.minutes, pkg.priceUsd)}
                  className={
                    'w-full rounded-full py-2.5 text-xs font-extrabold transition ' +
                    (isPopular
                      ? 'btn-gold-luxury'
                      : 'border border-[var(--border)] bg-[var(--muted)] hover:border-[var(--ring)]')
                  }
                >
                  {isVisitorSandbox
                    ? `+${pkg.minutes} min · ${L.addPack}`
                    : `+${pkg.minutes} min · $${pkg.priceUsd}`}
                </button>
              </div>
            )
          })}
        </div>

        {/* Real Visa/Mastercard (Paddle) & On-Chain USDT (TRC20) Instant Top-Up Checkout Drawer */}
        {checkoutPkg && !isVisitorSandbox && (
          <div className="rounded-3xl border-2 border-[var(--ring)] bg-[var(--card-solid)] p-5 text-xs shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ring)]">
                  {lang === 'ru'
                    ? 'МГНОВЕННАЯ ОПЛАТА ПАКЕТА'
                    : lang === 'ar'
                    ? 'الدفع الفوري وتفعيل الدقائق'
                    : 'INSTANT PACKAGE ACTIVATION'}
                </p>
                <h4 className="font-serif-display mt-0.5 text-2xl font-bold">
                  +<bdi dir="ltr">{checkoutPkg.minutes.toLocaleString()}</bdi> min —{' '}
                  <bdi dir="ltr">${checkoutPkg.priceUsd}</bdi>
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPkg(null)}
                className="rounded-full border border-[var(--border)] p-1.5 opacity-75 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {/* Option 1: Visa / Mastercard / Apple Pay via Paddle */}
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-extrabold">
                    <CreditCard size={15} className="text-[var(--ring)]" />
                    <span>Visa / Mastercard / Apple Pay</span>
                  </p>
                  <p className="mt-1 text-[11px] opacity-75">
                    {lang === 'ru'
                      ? 'Автоматическое зачисление минут сразу после оплаты картой через защищённый шлюз.'
                      : lang === 'ar'
                      ? 'تُضاف الدقائق تلقائياً فور إتمام الدفع بالبطاقة البنكية.'
                      : 'Minutes unlock automatically via webhook immediately after card checkout.'}
                  </p>
                </div>
                {liveCheckoutLinks[checkoutPkg.id] ? (
                  <button
                    type="button"
                    onClick={() => {
                      const url = liveCheckoutLinks[checkoutPkg.id]!
                      const sep = url.includes('?') ? '&' : '?'
                      window.open(
                        `${url}${sep}custom_data[package_id]=${encodeURIComponent(checkoutPkg.id)}`,
                        '_blank',
                        'noopener,noreferrer'
                      )
                    }}
                    className="btn-gold-luxury mt-4 w-full rounded-full py-2.5 text-xs font-extrabold"
                  >
                    {lang === 'ru'
                      ? `Оплатить картой $${checkoutPkg.priceUsd}`
                      : lang === 'ar'
                      ? `ادفع بالبطاقة $${checkoutPkg.priceUsd}`
                      : `Pay $${checkoutPkg.priceUsd} by Card`}
                  </button>
                ) : (
                  <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[11px] opacity-75">
                    {lang === 'ru'
                      ? 'Оплата картой подключится после активации Paddle checkout URL.'
                      : lang === 'ar'
                      ? 'سيُفعّل الدفع بالبطاقة فور ربط رابط Paddle.'
                      : 'Card checkout activates automatically once Paddle checkout URL is set.'}
                  </p>
                )}
              </div>

              {/* Option 2: Instant On-Chain USDT (TRC20) Auto-Unlock */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
                <p className="inline-flex items-center gap-1.5 font-extrabold">
                  <Wallet size={15} className="text-[var(--ring)]" />
                  <span>USDT (TRC20) · 1-Click Blockchain Unlock</span>
                </p>
                {platformUsdtWallet ? (
                  <form onSubmit={verifyUsdtPackageTopup} className="mt-2 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-2">
                      <code className="truncate font-mono text-[11px]" dir="ltr">
                        {platformUsdtWallet}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(platformUsdtWallet)
                          setCopiedWallet(true)
                          setTimeout(() => setCopiedWallet(false), 1800)
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--ring)] px-2.5 py-1 text-[10px] font-bold text-[var(--ring)]"
                      >
                        {copiedWallet ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedWallet ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        required
                        dir="ltr"
                        value={usdtTxid}
                        onChange={(e) => setUsdtTxid(e.target.value)}
                        placeholder="Paste 64-char TRON TXID..."
                        className="w-full py-2 font-mono text-[11px]"
                      />
                      <button
                        type="submit"
                        disabled={verifyingUsdt}
                        className="btn-gold-luxury shrink-0 rounded-full px-4 py-2 text-[11px] font-extrabold disabled:opacity-50"
                      >
                        {verifyingUsdt ? '•••' : 'Verify'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[11px] opacity-75">
                    {lang === 'ru'
                      ? 'Укажите PLATFORM_USDT_TRC20_WALLET в настройках окружения для авто-пополнения в USDT.'
                      : lang === 'ar'
                      ? 'أضف PLATFORM_USDT_TRC20_WALLET في إعدادات البيئة لتفعيل الشحن الفوري بـ USDT.'
                      : 'Set PLATFORM_USDT_TRC20_WALLET in environment settings to accept instant USDT top-ups.'}
                  </p>
                )}
              </div>
            </div>

            {checkoutFeedback && (
              <p
                className={`mt-3 rounded-xl px-3 py-2 font-bold ${
                  checkoutFeedback.ok
                    ? 'bg-emerald-500/15 text-emerald-700'
                    : 'bg-rose-500/15 text-rose-600'
                }`}
              >
                {checkoutFeedback.text}
              </p>
            )}
          </div>
        )}

        <p className="text-end text-xs font-bold text-emerald-700">
          Apple Pay · Visa / MC · USDT (TRC20)
        </p>

        {/* Admin-Only Operating Cost & Contribution Margin Calculator (hidden in visitor ?sandbox=1) */}
        {!isVisitorSandbox && (
          <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--muted)]/40 p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-serif-display text-xl font-bold">
                  {lang === 'ru'
                    ? 'Калькулятор себестоимости и маржи Voice AI (Только для админа)'
                    : lang === 'ar'
                    ? 'حاسبة التكلفة والهامش التشغيلي (للإدارة فقط)'
                    : 'Admin Operating Cost & Margin Calculator (Estimates)'}
                </h4>
                <p className="text-[11px] opacity-70">
                  {lang === 'ru'
                    ? 'Примерные оценки расходов провайдеров — не являются фактическим биллингом.'
                    : lang === 'ar'
                    ? 'تقديرات استرشادية لتكلفة المزودين وليست فواتير فعلية.'
                    : 'Configurable provider cost estimates (example defaults — not actual provider billing).'}
                </p>
              </div>
              <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-0.5 text-[11px] font-bold">
                {(['vip', 'eco'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCalcProfile(p)}
                    className={
                      'rounded-full px-3 py-1 transition ' +
                      (calcProfile === p ? 'btn-gold-luxury' : 'opacity-75')
                    }
                  >
                    {p === 'vip' ? 'VIP Voice' : 'Eco Voice'}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const activeCost = costProfiles[calcProfile]
              const setField = (k: keyof Omit<VoiceCostProfile, 'profileName'>, v: number) => {
                setCostProfiles((prev) => ({
                  ...prev,
                  [calcProfile]: {
                    ...prev[calcProfile],
                    [k]: Number.isFinite(v) && v >= 0 ? v : 0,
                  },
                }))
              }
              return (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {(
                      [
                        ['vapiHostingPerMin', 'Vapi / min ($)'],
                        ['sttPerMin', 'STT / min ($)'],
                        ['ttsPerMin', 'TTS / min ($)'],
                        ['llmPerMin', 'LLM / min ($)'],
                        ['telephonyPerMin', 'Telephony / min ($)'],
                        ['otherPerMin', 'Other / min ($)'],
                        ['paymentFeePercent', 'Pay Fee (%)'],
                        ['paymentFeeFixedUsd', 'Pay Fixed ($)'],
                      ] as Array<[keyof Omit<VoiceCostProfile, 'profileName'>, string]>
                    ).map(([field, label]) => (
                      <label key={field} className="block">
                        <span className="mb-1 block text-[10px] font-bold uppercase opacity-70">{label}</span>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          dir="ltr"
                          value={activeCost[field]}
                          onChange={(e) => setField(field, Number(e.target.value))}
                          className="w-full py-1.5 text-xs"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card-solid)]">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-[var(--border)] bg-[var(--muted)]/50 font-bold uppercase">
                        <tr>
                          <th className="px-3 py-2">Package</th>
                          <th className="px-3 py-2">Est. Cost/Min</th>
                          <th className="px-3 py-2">Est. Pkg Cost</th>
                          <th className="px-3 py-2">Pay Fee</th>
                          <th className="px-3 py-2">Est. Contribution</th>
                          <th className="px-3 py-2">Margin</th>
                        </tr>
                      </thead>
                      <tbody>
                        {VOICE_TOPUP_PACKAGES.map((pkg) => {
                          const econ = computePackageUnitEconomics({
                            priceUsd: pkg.priceUsd,
                            minutes: pkg.minutes,
                            costProfile: activeCost,
                          })
                          return (
                            <tr key={pkg.id} className="border-b border-[var(--border)] last:border-0">
                              <td className="px-3 py-2 font-bold">
                                {pkg.minutes} min (${pkg.priceUsd})
                              </td>
                              <td className="px-3 py-2 font-mono">${econ.costPerMin.toFixed(3)}</td>
                              <td className="px-3 py-2 font-mono">${econ.estimatedPackageCost.toFixed(2)}</td>
                              <td className="px-3 py-2 font-mono">${econ.paymentFee.toFixed(2)}</td>
                              <td className="px-3 py-2 font-mono font-bold">
                                ${econ.contributionUsd.toFixed(2)}
                              </td>
                              <td className="px-3 py-2">
                                {econ.isNegativeMargin ? (
                                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-bold text-rose-700">
                                    ⚠ {econ.marginPct}% (Negative)
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-700">
                                    {econ.marginPct}%
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* Verified Upsells (ON/OFF) & Strict Knowledge Base */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="luxury-panel space-y-4 p-5 sm:p-6">
          <div>
            <h3 className="font-serif-display flex items-center gap-2 text-2xl font-bold">
              <Gift size={18} className="text-[var(--ring)]" />
              <span>{L.upsellsTitle}</span>
            </h3>
            <p className="text-xs opacity-70">{L.upsellsSub}</p>
          </div>
          <div className="space-y-2.5">
            {upsells.map((u) => (
              <div
                key={u.id}
                className={
                  'flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ' +
                  (u.enabled
                    ? 'border-emerald-500/35 bg-emerald-500/5'
                    : 'border-[var(--border)] opacity-60')
                }
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold">{u.name[lang]}</p>
                  <p className="text-[11px] opacity-70">
                    <bdi dir="ltr">{u.priceLabel}</bdi> · {u.enabled ? L.onHint : L.offHint}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleUpsell(u.id)}
                  className={
                    'shrink-0 rounded-full px-3.5 py-1 text-[11px] font-extrabold transition ' +
                    (u.enabled
                      ? 'bg-emerald-600 text-white'
                      : 'border border-[var(--border)] bg-[var(--muted)]')
                  }
                >
                  {u.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="luxury-panel space-y-4 p-5 sm:p-6">
          <div>
            <h3 className="font-serif-display flex items-center gap-2 text-2xl font-bold">
              <Brain size={18} className="text-[var(--ring)]" />
              <span>{L.kbTitle}</span>
            </h3>
            <p className="text-xs opacity-70">{L.kbSub}</p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              placeholder={L.addRulePlaceholder}
              className="min-w-0 flex-1 text-xs"
            />
            <button
              type="button"
              onClick={handleAddRule}
              className="btn-gold-luxury inline-flex shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-extrabold"
            >
              <Plus size={14} />
              <span>{L.addRuleBtn}</span>
            </button>
          </div>
          <div className="max-h-64 space-y-2.5 overflow-y-auto pe-1">
            {state.knowledgeRules.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-3.5 text-xs"
              >
                <p className="font-extrabold">{r.title[lang]}</p>
                <p className="mt-1 opacity-75">{r.body[lang]}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* System Operations & Protections (Moved cleanly out of client storefront) */}
      <div className="luxury-panel space-y-3 p-5 sm:p-6">
        <h3 className="font-serif-display text-xl font-bold">{L.sysTitle}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {[
            { t: L.sys1Title, d: L.sys1Desc },
            { t: L.sys2Title, d: L.sys2Desc },
            { t: L.sys3Title, d: L.sys3Desc },
          ].map((s, idx) => (
            <div key={idx} className="rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] p-4">
              <p className="text-xs font-extrabold">{s.t}</p>
              <p className="mt-1 text-[11px] opacity-70">{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
