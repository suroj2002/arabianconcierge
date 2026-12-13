'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { Lang } from '@/lib/i18n-ui'

const LANGS: Lang[] = ['en', 'ru', 'ar']

export default function LanguageSwitch({ lang }: { lang: Lang }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Immediately keep <html lang dir> synced with ?lang= URL overrides on first hydration
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.cookie = `lang=${lang}; path=/; max-age=31536000`
  }, [lang])

  function switchLang(nextLang: Lang) {
    if (nextLang === lang) return
    document.cookie = `lang=${nextLang}; path=/; max-age=31536000`
    document.documentElement.lang = nextLang
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('lang', nextLang)
    } catch {}

    const params = new URLSearchParams(searchParams?.toString() || '')
    params.set('lang', nextLang)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    router.refresh()
  }

  return (
    <div
      className="inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-0.5"
      role="group"
      aria-label="Language"
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchLang(l)}
          className={
            'rounded-full px-2 py-1 text-[11px] font-bold uppercase transition sm:px-2.5 ' +
            (l === lang
              ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
              : 'opacity-70 hover:opacity-100')
          }
        >
          {l}
        </button>
      ))}
    </div>
  )
}
