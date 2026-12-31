'use client'

import Link from 'next/link'
import {
  Anchor,
  ArrowRight,
  CalendarClock,
  Car,
  CheckCircle2,
  Crown,
  Globe,
  Home,
  Layers,
  MessageSquareText,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import { B2B_COPY } from '@/lib/i18n-b2b'
import { SAAS_PLANS } from '@/lib/saas-pricing'
import type { Lang } from '@/lib/types/database'
import LanguageSwitch from './LanguageSwitch'
import ThemeToggle from './ThemeToggle'

interface B2BHomepageProps {
  lang: Lang
  theme: 'light' | 'dark'
}

export default function B2BHomepage({ lang, theme }: B2BHomepageProps) {
  const C = B2B_COPY[lang]
  const qs = `?lang=${lang}`

  const industries = [
    {
      id: 'yacht',
      href: `/demo/yacht${qs}`,
      icon: Anchor,
      title: { en: 'Yacht Charter', ru: 'Аренда яхт', ar: 'تأجير اليخوت' }[lang],
      desc: {
        en: 'Hourly marina packages, crew & VAT breakdown, and 20% deposit slot locks.',
        ru: 'Почасовые пакеты в марине, расчёт НДС и фиксация слота депозитом 20%.',
        ar: 'باقات بالساعة في المرسى مع حساب الضريبة وتثبيت الموعد بعربون 20%.',
      }[lang],
    },
    {
      id: 'rental',
      href: `/demo/rental${qs}`,
      icon: Car,
      title: { en: 'Luxury Car Rental', ru: 'Аренда суперкаров', ar: 'تأجير السيارات الفاخرة' }[lang],
      desc: {
        en: 'Color/edition inventory tracking, multi-day packages, and hotel delivery intake.',
        ru: 'Учёт цветов и комплектаций, многодневные тарифы и подача к отелю.',
        ar: 'متابعة الألوان والنسخ، باقات الأيام المتعددة وتوصيل الفنادق.',
      }[lang],
    },
    {
      id: 'chauffeur',
      href: `/demo/chauffeur${qs}`,
      icon: UserCheck,
      title: { en: 'VIP Chauffeur', ru: 'VIP-водитель', ar: 'سائق خاص VIP' }[lang],
      desc: {
        en: 'Flight-tracked airport transfers, protocol drivers, and hourly city bookings.',
        ru: 'Трансферы из аэропорта, отслеживание рейсов и почасовая аренда с водителем.',
        ar: 'توصيل المطارات مع متابعة الرحلات وباقات الساعات التنفيذية.',
      }[lang],
    },
    {
      id: 'stays',
      href: `/demo/stays${qs}`,
      icon: Home,
      title: { en: 'Luxury Villas', ru: 'Элитные виллы', ar: 'الفلل الفاخرة' }[lang],
      desc: {
        en: 'Date-based villa and penthouse reservations with concierge check-in notes.',
        ru: 'Бронирование вилл и пентхаусов по датам с пожеланиями к заезду.',
        ar: 'حجز الفلل والبنتهاوس بالتواريخ مع تفاصيل الوصول والضيافة.',
      }[lang],
    },
  ]

  const integrations = [
    { name: 'Stripe Checkout & Refunds', status: { en: 'Test / Live Ready', ru: 'Готово (Test/Live)', ar: 'جاهز (تجريبي/مباشر)' }[lang], ok: true },
    { name: 'Ziina UAE Gateway', status: { en: 'API Ready', ru: 'API готово', ar: 'جاهز للربط' }[lang], ok: true },
    { name: 'USDT (TRC20) On-Chain', status: { en: 'Live Verification', ru: 'Ончейн-проверка', ar: 'تحقق مباشر' }[lang], ok: true },
    { name: 'Vapi WebRTC + ElevenLabs', status: { en: 'Voice AI Ready', ru: 'Голосовой AI готов', ar: 'الصوت الذكي جاهز' }[lang], ok: true },
    { name: 'Google Gemini Text AI', status: { en: 'Live Concierge', ru: 'Текстовый AI готов', ar: 'المساعد النصي جاهز' }[lang], ok: true },
    { name: 'Telegram 1-Click Verify', status: { en: 'Active Alerts', ru: 'Активные алерты', ar: 'تنبيهات فورية' }[lang], ok: true },
    { name: '1-Line Website Widget', status: { en: 'Live (/widget.js)', ru: 'Готов (/widget.js)', ar: 'جاهز (/widget.js)' }[lang], ok: true },
    { name: 'WhatsApp Cloud API (Meta)', status: { en: 'Pending Configuration', ru: 'Ожидает настройки', ar: 'بانتظار الإعداد' }[lang], ok: false },
  ]

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen pb-16">
      {/* 1. Navigation */}
      <header className="sticky top-3 z-30 mx-3 flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 shadow-xl backdrop-blur-2xl sm:mx-auto sm:max-w-6xl sm:px-6">
        <Link href={`/${qs}`} className="flex items-center gap-2.5 min-w-0">
          <div className="btn-gold-luxury flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-serif-display text-base font-bold">
            A
          </div>
          <span className="truncate font-serif-display text-base font-bold tracking-[0.08em] sm:text-lg">
            ARABIAN CONCIERGE
          </span>
        </Link>

        <nav className="hidden items-center gap-5 text-xs font-bold md:flex">
          <a href="#demos" className="opacity-80 hover:opacity-100">{C.navDemos}</a>
          <Link href={`/pricing${qs}`} className="opacity-80 hover:opacity-100">{C.navPricing}</Link>
          <Link href={`/integrations${qs}`} className="opacity-80 hover:opacity-100">{C.navIntegrations}</Link>
          <Link href={`/partners${qs}`} className="opacity-80 hover:opacity-100">{C.navPartners}</Link>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
          <Link
            href={`/book-demo${qs}`}
            className="btn-gold-luxury hidden rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider sm:inline-flex"
          >
            {C.navBookDemo}
          </Link>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 text-center sm:px-6 sm:pt-16">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[var(--ring)]/35 bg-[var(--ring)]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
          <Crown size={14} />
          <span>{C.heroEyebrow}</span>
        </div>

        <h1 className="foil-shimmer-text font-serif-display mx-auto mt-5 max-w-4xl text-4xl font-bold leading-[1.08] sm:text-6xl">
          {C.heroTitle}
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed opacity-85 sm:text-base">
          {C.heroSub}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href="#demos"
            className="btn-gold-luxury inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider sm:text-sm"
          >
            <span>{C.ctaPrimary}</span>
            <ArrowRight size={15} />
          </a>
          <Link
            href={`/book-demo${qs}`}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ring)]/60 bg-[var(--card)] px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--foreground)] transition hover:border-[var(--ring)] sm:text-sm"
          >
            <span>{C.ctaSecondary}</span>
          </Link>
        </div>
      </section>

      {/* 3 & 6. Interactive Demo Selection & Supported Industries */}
      <section id="demos" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-10 sm:px-6">
        <div className="mb-6 text-center">
          <h2 className="font-serif-display text-3xl font-semibold sm:text-4xl">{C.demosTitle}</h2>
          <p className="mt-1.5 text-xs opacity-75 sm:text-sm">{C.demosSub}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {industries.map((ind) => {
            const Icon = ind.icon
            return (
              <Link
                key={ind.id}
                href={ind.href}
                className="luxury-card flex flex-col justify-between p-5 transition hover:border-[var(--ring)]"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--ring)]/30 bg-[var(--ring)]/10 text-[var(--ring)]">
                    <Icon size={18} />
                  </div>
                  <h3 className="font-serif-display mt-3 text-2xl font-semibold">{ind.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed opacity-75">{ind.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--ring)]">
                  <span>{C.openDemo}</span>
                  <ArrowRight size={13} />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* 4. Problems Solved */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="font-serif-display text-center text-3xl font-semibold sm:text-4xl">{C.problemsTitle}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {C.problems.map((p) => (
            <div key={p.title} className="luxury-panel p-5 sm:p-6">
              <h3 className="text-base font-extrabold text-[var(--ring)]">{p.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed opacity-80 sm:text-sm">{p.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. How It Works */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="font-serif-display text-center text-3xl font-semibold sm:text-4xl">{C.howTitle}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {C.howSteps.map((s) => (
            <div key={s.step} className="luxury-card p-6">
              <span className="font-mono text-xs font-extrabold text-[var(--ring)]">{s.step}</span>
              <h3 className="font-serif-display mt-1.5 text-2xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-xs leading-relaxed opacity-80">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. AI Voice and AI Chat */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="luxury-card p-6 sm:p-8">
          <div className="max-w-2xl">
            <h2 className="font-serif-display text-3xl font-semibold">{C.voiceChatTitle}</h2>
            <p className="mt-1.5 text-xs opacity-75 sm:text-sm">{C.voiceChatSub}</p>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-5">
              <p className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--ring)]">
                <Mic size={16} />
                <span>Voice AI (WebRTC)</span>
              </p>
              <ul className="mt-3 space-y-2 text-xs opacity-85">
                {C.voicePoints.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-5">
              <p className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--ring)]">
                <MessageSquareText size={16} />
                <span>AI Text Concierge</span>
              </p>
              <ul className="mt-3 space-y-2 text-xs opacity-85">
                {C.chatPoints.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Booking & Deposit Management */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="font-serif-display text-center text-3xl font-semibold sm:text-4xl">{C.bookingTitle}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {C.bookingPoints.map((bp) => (
            <div key={bp.title} className="luxury-panel p-5">
              <CalendarClock size={18} className="text-[var(--ring)]" />
              <h3 className="mt-2.5 text-sm font-extrabold">{bp.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed opacity-80">{bp.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 9 & 10. White-Label Customization & Supported Languages */}
      <section className="mx-auto grid max-w-6xl gap-5 px-4 py-10 sm:px-6 md:grid-cols-2">
        <div className="luxury-card p-6">
          <Layers size={20} className="text-[var(--ring)]" />
          <h2 className="font-serif-display mt-2 text-2xl font-semibold">{C.whiteLabelTitle}</h2>
          <p className="mt-1 text-xs opacity-75">{C.whiteLabelSub}</p>
          <ul className="mt-4 space-y-2 text-xs opacity-85">
            {C.whiteLabelPoints.map((w) => (
              <li key={w} className="flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="luxury-card p-6">
          <Globe size={20} className="text-[var(--ring)]" />
          <h2 className="font-serif-display mt-2 text-2xl font-semibold">{C.langsTitle}</h2>
          <p className="mt-1 text-xs opacity-75">{C.langsSub}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-3.5 py-1.5">English (LTR)</span>
            <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-3.5 py-1.5">العربية (RTL)</span>
            <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-3.5 py-1.5">Русский</span>
          </div>
          <p className="mt-4 text-xs opacity-75">
            GCC Markets: Dubai (AED) · Riyadh (SAR) · Jeddah (SAR) · Doha (QAR) · Muscat (OMR)
          </p>
        </div>
      </section>

      {/* 11. Integrations */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-5 text-center">
          <h2 className="font-serif-display text-3xl font-semibold">{C.integrationsTitle}</h2>
          <p className="mt-1 text-xs opacity-75">{C.integrationsSub}</p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {integrations.map((intg) => (
            <div key={intg.name} className="luxury-panel flex items-center justify-between gap-2 px-4 py-3 text-xs">
              <span className="font-bold">{intg.name}</span>
              <span
                className={
                  'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ' +
                  (intg.ok ? 'bg-emerald-500/15 text-emerald-700' : 'bg-amber-500/15 text-amber-800')
                }
              >
                {intg.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 12. Pricing Preview */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 text-center">
          <h2 className="font-serif-display text-3xl font-semibold sm:text-4xl">{C.pricingTitle}</h2>
          <p className="mt-1 text-xs opacity-75">{C.pricingSub}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {SAAS_PLANS.filter((p) => !p.offerOnly).map((plan) => (
            <div key={plan.id} className="luxury-card flex flex-col justify-between p-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ring)]">{plan.name}</p>
                <p className="font-serif-display mt-2 text-4xl font-bold">
                  <bdi dir="ltr">${plan.monthlyUsd}</bdi>
                  <span className="text-xs font-normal opacity-70"> / mo</span>
                </p>
                <p className="mt-1 text-xs font-semibold opacity-80">
                  + <bdi dir="ltr">${plan.setupUsd}</bdi> setup · <bdi dir="ltr">{plan.includedVoiceMinutes}</bdi> voice min/mo
                </p>
                <p className="mt-3 text-xs opacity-75">{plan.tagline[lang]}</p>
              </div>
              <Link
                href={`/book-demo?lang=${lang}&plan=${plan.id}`}
                className="btn-gold-luxury mt-5 block rounded-full py-2.5 text-center text-xs font-extrabold uppercase"
              >
                {C.ctaSecondary}
              </Link>
            </div>
          ))}
        </div>
        <div className="mt-5 text-center">
          <Link href={`/pricing${qs}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ring)] underline">
            <span>{C.viewFullPricing}</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </section>

      {/* 13. FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <h2 className="font-serif-display text-center text-3xl font-semibold">{C.faqTitle}</h2>
        <div className="mt-6 space-y-3">
          {C.faqs.map((f) => (
            <div key={f.q} className="luxury-panel p-5">
              <h3 className="text-sm font-extrabold">{f.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed opacity-80">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 14. Final CTA */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="luxury-card p-8 text-center">
          <Sparkles size={24} className="mx-auto text-[var(--ring)]" />
          <h2 className="font-serif-display mt-2 text-3xl font-semibold sm:text-4xl">{C.finalTitle}</h2>
          <p className="mx-auto mt-2 max-w-xl text-xs opacity-80 sm:text-sm">{C.finalSub}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={`/demo/yacht${qs}`} className="btn-gold-luxury rounded-full px-6 py-3 text-xs font-extrabold uppercase">
              {C.ctaPrimary}
            </Link>
            <Link
              href={`/book-demo${qs}`}
              className="rounded-full border border-[var(--ring)] px-6 py-3 text-xs font-bold uppercase text-[var(--ring)]"
            >
              {C.ctaSecondary}
            </Link>
          </div>
        </div>
      </section>

      {/* 15. Footer */}
      <footer className="mx-auto max-w-6xl border-t border-[var(--border)] px-4 pt-8 text-xs opacity-80 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-bold text-[var(--ring)]">ARABIAN CONCIERGE</span> · {C.footerTagline}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href={`/pricing${qs}`} className="underline">{C.navPricing}</Link>
            <Link href={`/integrations${qs}`} className="underline">{C.navIntegrations}</Link>
            <Link href={`/partners${qs}`} className="underline">{C.navPartners}</Link>
            <Link href={`/book-demo${qs}`} className="underline">{C.navBookDemo}</Link>
            <Link href={`/legal/privacy${qs}`} className="underline">Privacy</Link>
            <Link href={`/legal/terms${qs}`} className="underline">Terms</Link>
            <Link href={`/legal/refund${qs}`} className="underline">Refund</Link>
          </div>
        </div>
      </footer>
    </main>
  )
}
