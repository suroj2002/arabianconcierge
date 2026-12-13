'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Moon, Sun } from 'lucide-react'
import { t, type Lang } from '@/lib/i18n-ui'

export default function ThemeToggle({
  theme: initialTheme,
  lang = 'en',
}: {
  theme: 'light' | 'dark'
  lang?: Lang
}) {
  const router = useRouter()
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const next = theme === 'dark' ? 'light' : 'dark'
  const label = theme === 'dark' ? t(lang, 'themeLight') : t(lang, 'themeDark')

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        setTheme(next)
        document.cookie = `theme=${next}; path=/; max-age=31536000`
        document.documentElement.dataset.theme = next
        try {
          localStorage.setItem('theme', next)
        } catch {}
        router.refresh()
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold transition hover:border-[var(--ring)]"
    >
      {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
