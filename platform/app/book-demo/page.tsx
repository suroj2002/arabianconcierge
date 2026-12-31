import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Metadata } from 'next'
import type { Lang } from '@/lib/types/database'
import ConsultationForm from '@/components/ConsultationForm'
import LanguageSwitch from '@/components/LanguageSwitch'
import ThemeToggle from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: 'Book a Free Consultation — Arabian Concierge',
  description: 'Request a tailored AI concierge and direct booking consultation for your luxury fleet.',
}

export default function BookDemoPage({
  searchParams = {},
}: {
  searchParams?: { lang?: string; plan?: string; theme?: string }
}) {
  const cookieStore = cookies()
  const rawLang = searchParams.lang || cookieStore.get('lang')?.value
  const lang: Lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
  const theme: 'light' | 'dark' =
    (searchParams.theme || cookieStore.get('theme')?.value) === 'dark' ? 'dark' : 'light'

  const title =
    lang === 'ru'
      ? 'Заказать бесплатную консультацию'
      : lang === 'ar'
      ? 'احجز استشارة مجانية'
      : 'Book a Free Consultation'
  const sub =
    lang === 'ru'
      ? 'Оставьте контакты — мы подготовим демо под ваш флот, валюту и каналы оплаты.'
      : lang === 'ar'
      ? 'أدخل بيانات شركتك وسنجهّز عرضاً مخصصاً لأسطولك وعملتك وبوابات الدفع الخاصة بك.'
      : 'Share your fleet details and target market. We will configure a tailored walkthrough under your own brand.'

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto max-w-3xl px-4 py-8 pb-20 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/?lang=${lang}`}
          className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-bold"
        >
          {lang === 'ru' ? '← На главную' : lang === 'ar' ? '→ الرئيسية' : '← Back to Platform'}
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </div>

      <header className="mb-6 text-center">
        <h1 className="font-serif-display text-4xl font-semibold sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-2 max-w-xl text-xs opacity-75 sm:text-sm">{sub}</p>
      </header>

      <ConsultationForm lang={lang} defaultPlan={searchParams.plan || ''} />
    </main>
  )
}
