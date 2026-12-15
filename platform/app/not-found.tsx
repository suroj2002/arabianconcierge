import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Lang } from '@/lib/i18n-ui'

export const dynamic = 'force-dynamic'

const COPY: Record<Lang, { title: string; desc: string; cta: string }> = {
  en: {
    title: 'Page not found',
    desc: 'This route does not exist. Return to the fleet to continue your reservation.',
    cta: 'Return to fleet',
  },
  ru: {
    title: 'Страница не найдена',
    desc: 'Такой страницы не существует. Вернитесь к флоту, чтобы продолжить бронирование.',
    cta: 'К флоту',
  },
  ar: {
    title: 'الصفحة غير موجودة',
    desc: 'هذا الرابط غير موجود. عد إلى الأسطول لمتابعة حجزك.',
    cta: 'عودة إلى الأسطول',
  },
}

export default function NotFoundPage() {
  const raw = cookies().get('lang')?.value
  const lang: Lang = raw === 'ru' || raw === 'ar' ? raw : 'en'
  const copy = COPY[lang]

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="luxury-card w-full p-8">
        <p className="text-xs font-bold tracking-[0.3em] opacity-60">404</p>
        <h1 className="font-serif-display mt-3 text-4xl font-semibold">{copy.title}</h1>
        <p className="mt-3 text-sm leading-relaxed opacity-75">{copy.desc}</p>
        <div className="mt-6">
          <Link
            href={`/?lang=${lang}`}
            className="inline-block rounded-full bg-[var(--accent)] px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
          >
            {copy.cta}
          </Link>
        </div>
      </div>
    </main>
  )
}
