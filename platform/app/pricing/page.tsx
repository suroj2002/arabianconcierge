import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Metadata } from 'next'
import { CheckCircle2, Clock } from 'lucide-react'
import { SAAS_PLANS, VOICE_PACKAGES_V2 } from '@/lib/saas-pricing'
import type { Lang } from '@/lib/types/database'
import LanguageSwitch from '@/components/LanguageSwitch'
import ThemeToggle from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: 'Pricing — Arabian Concierge B2B SaaS & Voice AI',
  description:
    'Transparent monthly SaaS plans, one-time setup fees, and prepaid Voice AI minute packages for luxury service operators.',
}

export default function PricingPage({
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

  const paddleConfigured = Boolean(
    process.env.NEXT_PUBLIC_PADDLE_PLAN_STARTER_URL ||
      process.env.NEXT_PUBLIC_PADDLE_PLAN_BUSINESS_URL
  )

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto max-w-6xl px-4 py-8 pb-20 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${qs}`}
          className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-bold"
        >
          {lang === 'ru' ? '← На главную' : lang === 'ar' ? '→ الرئيسية' : '← Back to Platform'}
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch lang={lang} />
          <ThemeToggle theme={theme} lang={lang} />
        </div>
      </div>

      <header className="mb-10 text-center">
        <h1 className="font-serif-display text-4xl font-semibold sm:text-5xl">
          {lang === 'ru'
            ? 'Тарифы платформы и пакеты голосовых минут'
            : lang === 'ar'
            ? 'باقات المنصة وباقات دقائق الصوت'
            : 'SaaS Plans & Prepaid Voice AI Minutes'}
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-xs opacity-80 sm:text-sm">
          {lang === 'ru'
            ? 'Ежемесячная подписка и разовая настройка указаны раздельно. Включённые минуты отделены от докупаемых пакетов. WhatsApp Cloud API отмечен как ожидающий настройки до одобрения Meta.'
            : lang === 'ar'
            ? 'يتم عرض الاشتراك الشهري ورسوم التأسيس بشكل منفصل. الدقائق المشمولة منفصلة عن الباقات الإضافية. تكامل WhatsApp Cloud API بانتظار اعتماد Meta.'
            : 'Monthly access and one-time setup fees are billed clearly and separately. Included plan minutes are tracked separately from prepaid top-up packs. WhatsApp Cloud API remains Pending Configuration until Meta approval.'}
        </p>
      </header>

      {/* SaaS Subscription Plans */}
      <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {SAAS_PLANS.map((plan) => (
          <article
            key={plan.id}
            className={
              'luxury-card flex flex-col justify-between p-6 ' +
              (plan.id === 'business' ? 'ring-2 ring-[var(--ring)]' : '')
            }
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ring)]">
                  {plan.name}
                </span>
                {plan.badge && (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    {plan.badge[lang]}
                  </span>
                )}
              </div>

              <div className="mt-3">
                <p className="font-serif-display text-4xl font-bold">
                  <bdi dir="ltr">${plan.monthlyUsd}</bdi>
                  <span className="text-xs font-normal opacity-70"> / month</span>
                </p>
                <div className="mt-2 inline-block rounded-lg border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1 text-xs font-bold">
                  Setup: <bdi dir="ltr">${plan.setupUsd}</bdi> (one-time)
                </div>
              </div>

              <p className="mt-3 text-xs font-bold text-emerald-700">
                <bdi dir="ltr">{plan.includedVoiceMinutes}</bdi> included voice minutes / mo
              </p>
              <p className="mt-2 text-xs opacity-75">{plan.tagline[lang]}</p>

              <ul className="mt-4 space-y-2 text-xs opacity-85">
                {plan.features[lang].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6">
              {plan.offerOnly ? (
                <Link
                  href={`/book-demo?lang=${lang}&plan=${plan.id}`}
                  className="block rounded-full border border-[var(--ring)] py-2.5 text-center text-xs font-extrabold uppercase text-[var(--ring)]"
                >
                  {lang === 'ru' ? 'Запросить по приглашению' : lang === 'ar' ? 'طلب عرض الشركاء' : 'Apply via Partner Offer'}
                </Link>
              ) : (
                <Link
                  href={`/book-demo?lang=${lang}&plan=${plan.id}`}
                  className="btn-gold-luxury block rounded-full py-2.5 text-center text-xs font-extrabold uppercase"
                >
                  {paddleConfigured
                    ? lang === 'ru'
                      ? 'Подключить тариф'
                      : lang === 'ar'
                      ? 'اشترك الآن'
                      : 'Select Plan'
                    : lang === 'ru'
                    ? 'Заказать консультацию'
                    : lang === 'ar'
                    ? 'احجز استشارة للتفعيل'
                    : 'Book Consultation'}
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>

      {/* Prepaid Voice AI Top-Up Packages */}
      <section className="mt-12">
        <div className="mb-6 text-center">
          <h2 className="font-serif-display text-3xl font-semibold">
            {lang === 'ru'
              ? 'Предоплаченные пакеты голосовых минут AI (опционально)'
              : lang === 'ar'
              ? 'باقات دقائق الصوت الإضافية مسبقة الدفع'
              : 'Prepaid Voice AI Top-Up Packages (Additional Usage)'}
          </h2>
          <p className="mt-1 text-xs opacity-75">
            {lang === 'ru'
              ? 'Используются только после расходования минут, включённых в тариф. Остановка при нулевом балансе.'
              : lang === 'ar'
              ? 'تُستخدم عند استهلاك الدقائق الشهرية المشمولة، مع إيقاف تلقائي عند الوصول للصفر.'
              : 'Used when included monthly minutes are exhausted, with strict zero-balance protection.'}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {VOICE_PACKAGES_V2.map((pkg) => (
            <div key={pkg.id} className="luxury-panel flex items-center justify-between gap-4 p-5">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--ring)]">
                  <Clock size={13} />
                  <span>{pkg.minutes.toLocaleString()} minutes</span>
                </p>
                <p className="font-serif-display mt-1 text-3xl font-bold">
                  <bdi dir="ltr">${pkg.priceUsd}</bdi>
                </p>
              </div>
              <Link
                href={`/book-demo?lang=${lang}&plan=${pkg.id}`}
                className="rounded-full border border-[var(--ring)] px-4 py-2 text-xs font-bold text-[var(--ring)]"
              >
                {lang === 'ru' ? 'Подробнее' : lang === 'ar' ? 'التفاصيل' : 'Enquire'}
              </Link>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
