import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Metadata } from 'next'
import type { Lang } from '@/lib/types/database'
import LanguageSwitch from '@/components/LanguageSwitch'
import ThemeToggle from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: 'Integrations — Arabian Concierge',
  description: 'Supported payment gateways, AI engines, widget SDK, and WhatsApp Cloud API readiness.',
}

export default function IntegrationsPage({
  searchParams = {},
}: {
  searchParams?: { lang?: string; theme?: string }
}) {
  const cookieStore = cookies()
  const rawLang = searchParams.lang || cookieStore.get('lang')?.value
  const lang: Lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
  const theme: 'light' | 'dark' =
    (searchParams.theme || cookieStore.get('theme')?.value) === 'dark' ? 'dark' : 'light'
  const qs = `?lang=${lang}`

  const items = [
    {
      name: 'Stripe Checkout & Refunds',
      category: 'Flow A (Broker Deposits)',
      status: 'Ready (Test Mode Active)',
      desc: 'Supports card & Apple Pay checkout sessions, signed webhooks, amount/currency verification, and API refunds.',
    },
    {
      name: 'Ziina UAE Gateway',
      category: 'Flow A (Broker Deposits)',
      status: 'API Ready',
      desc: 'Direct UAE payment intents and webhook confirmation for AED deposits.',
    },
    {
      name: 'TRON USDT (TRC20)',
      category: 'Flow A & Flow B',
      status: 'Live On-Chain Check',
      desc: 'Verifies public TRON blockchain transaction hashes with anti-replay TXID protection.',
    },
    {
      name: 'Paddle Billing v2',
      category: 'Flow B (SaaS Platform)',
      status: 'Pending Approval / Keys',
      desc: 'Handles platform SaaS subscriptions and prepaid Voice AI minute packs.',
    },
    {
      name: 'Vapi WebRTC + ElevenLabs + Soniox',
      category: 'Voice AI',
      status: 'Active',
      desc: 'Browser voice calls in EN, RU, and AR with server-enforced minute limits and recordings.',
    },
    {
      name: 'Google Gemini Text AI',
      category: 'Chat Concierge',
      status: 'Active',
      desc: 'Server-grounded catalog and VAT quoting with off-topic guardrails and human handoff.',
    },
    {
      name: 'Telegram Bot Verification',
      category: 'Operator Alerts',
      status: 'Active',
      desc: '1-click deposit verification, trial link alerts, and booking notifications.',
    },
    {
      name: 'Meta WhatsApp Cloud API',
      category: 'Messaging Channel',
      status: 'Pending Configuration',
      desc: 'Official webhook, message deduplication, audio handling, and human handoff pause built in; awaits Meta Business approval and credentials.',
    },
  ]

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto max-w-5xl px-4 py-8 pb-20 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${qs}`} className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-bold">
          {lang === 'ru' ? '← На главную' : lang === 'ar' ? '→ الرئيسية' : '← Back to Platform'}
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </div>

      <h1 className="font-serif-display text-4xl font-semibold sm:text-5xl">
        {lang === 'ru' ? 'Интеграции и статус готовности' : lang === 'ar' ? 'التكاملات وحالة الجاهزية' : 'Integrations & Readiness'}
      </h1>
      <p className="mt-2 text-xs opacity-75 sm:text-sm">
        {lang === 'ru'
          ? 'Актуальный статус платёжных шлюзов, AI-движков и каналов связи.'
          : lang === 'ar'
          ? 'الحالة الفعلية لبوابات الدفع ومحركات الذكاء الاصطناعي وقنوات التواصل.'
          : 'Transparent operational status of payment rails, AI engines, and messaging channels.'}
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {items.map((it) => (
          <article key={it.name} className="luxury-card p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">{it.category}</span>
              <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-[10px] font-bold">
                {it.status}
              </span>
            </div>
            <h2 className="font-serif-display mt-1.5 text-2xl font-semibold">{it.name}</h2>
            <p className="mt-1.5 text-xs leading-relaxed opacity-80">{it.desc}</p>
          </article>
        ))}
      </div>
    </main>
  )
}
