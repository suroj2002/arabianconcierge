import Link from 'next/link'
import { cookies } from 'next/headers'
import { t, type Lang } from '@/lib/i18n-ui'

export default function BookingCancelPage({
  searchParams,
}: {
  searchParams?: { lang?: string }
}) {
  const cookieLang = cookies().get('lang')?.value
  const raw = searchParams?.lang || cookieLang
  const lang: Lang = raw === 'ru' || raw === 'ar' ? raw : 'en'

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="luxury-card w-full p-8">
        <div className="text-5xl" aria-hidden>
          ↩️
        </div>
        <h1 className="font-serif-display mt-4 text-4xl font-semibold">
          {t(lang, 'cancelTitle')}
        </h1>
        <p className="mt-3 text-sm leading-relaxed opacity-75">
          {t(lang, 'cancelDesc')}
        </p>
        <div className="mt-6">
          <Link
            href={`/?lang=${lang}`}
            className="inline-block rounded-full bg-[var(--accent)] px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
          >
            {t(lang, 'returnFleet')}
          </Link>
        </div>
      </div>
    </main>
  )
}
