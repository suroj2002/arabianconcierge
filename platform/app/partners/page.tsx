import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Metadata } from 'next'
import type { Lang } from '@/lib/types/database'
import LanguageSwitch from '@/components/LanguageSwitch'
import ThemeToggle from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: 'Partner Program — Arabian Concierge',
  description: 'Co-selling and white-label implementation program for GCC agencies, web studios, and concierge consultants.',
}

export default function PartnersPage({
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

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto max-w-4xl px-4 py-8 pb-20 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${qs}`} className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-bold">
          {lang === 'ru' ? '← На главную' : lang === 'ar' ? '→ الرئيسية' : '← Back to Platform'}
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </div>

      <article className="luxury-card space-y-5 p-6 sm:p-8">
        <h1 className="font-serif-display text-4xl font-semibold sm:text-5xl">
          {lang === 'ru'
            ? 'Партнёрская программа для агентств и интеграторов'
            : lang === 'ar'
            ? 'برنامج الشركاء للوكالات ومقدمي الخدمات'
            : 'Agency & Implementation Partner Program'}
        </h1>
        <p className="text-sm leading-relaxed opacity-85">
          {lang === 'ru'
            ? 'Подключайте готовый AI-консьерж и систему депозитного бронирования к сайтам ваших клиентов в сфере яхт, суперкаров, трансферов и вилл — через виджет в 1 строку или выделенный white-label инстанс.'
            : lang === 'ar'
            ? 'اربط المساعد الذكي ونظام حجز العربون بمواقع عملائك في قطاع اليخوت والسيارات الفاخرة والسائقين والفلل عبر سطر واحد أو نسخة مستقلة باسمهم.'
            : 'Equip your luxury hospitality and mobility clients with 24/7 EN/RU/AR AI concierge and deposit slot locking — either via our 1-line widget or a dedicated white-label instance.'}
        </p>

        <div className="grid gap-4 sm:grid-cols-2 text-xs">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
            <h2 className="font-bold text-[var(--ring)]">Founding Partner Rate</h2>
            <p className="mt-1 opacity-80">$149/month + $199 setup (50 included voice minutes/mo) via approved partner onboarding.</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
            <h2 className="font-bold text-[var(--ring)]">Signed 3-Min Prospect Trials</h2>
            <p className="mt-1 opacity-80">Generate branded prospect demo links with server-enforced 180s voice caps and activity tracking.</p>
          </div>
        </div>

        <Link
          href={`/book-demo?lang=${lang}&plan=founding_partner`}
          className="btn-gold-luxury inline-block rounded-full px-6 py-3 text-xs font-extrabold uppercase"
        >
          {lang === 'ru' ? 'Подать заявку партнёра' : lang === 'ar' ? 'تقديم طلب شراكة' : 'Apply as Partner'}
        </Link>
      </article>
    </main>
  )
}
