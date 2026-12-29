import Link from 'next/link'
import { cookies } from 'next/headers'
import { t, type Lang } from '@/lib/i18n-ui'
import BookingStatusPoller from '@/components/BookingStatusPoller'

export default function BookingSuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string; booking_id?: string; lang?: string }
}) {
  const cookieLang = cookies().get('lang')?.value
  const raw = searchParams.lang || cookieLang
  const lang: Lang = raw === 'ru' || raw === 'ar' ? raw : 'en'
  const bookingId = searchParams.booking_id || null
  const refCode = bookingId ? bookingId.slice(0, 8).toUpperCase() : null

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="luxury-card w-full p-8">
        {bookingId ? (
          <BookingStatusPoller bookingId={bookingId} sessionId={searchParams.session_id} lang={lang} />
        ) : (
          <>
            <div className="text-5xl" aria-hidden>
              ⏳
            </div>
            <h1 className="font-serif-display mt-4 text-4xl font-semibold">
              {t(lang, 'successPendingTitle')}
            </h1>
            <p className="mt-3 text-sm leading-relaxed opacity-75">
              {t(lang, 'successPendingDesc')}
            </p>
          </>
        )}
        {refCode && (
          <p className="mt-5 inline-block rounded-full border border-[var(--border)] bg-[var(--muted)] px-5 py-2 text-xs font-bold">
            {t(lang, 'refLabel')}: <bdi dir="ltr" className="text-[var(--ring)]">#{refCode}</bdi>
          </p>
        )}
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
