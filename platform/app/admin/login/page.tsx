'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Lock } from 'lucide-react'
import { ta } from '@/lib/i18n-admin'
import type { Lang } from '@/lib/types/database'

export default function AdminLoginPage() {
  const router = useRouter()
  const [lang, setLang] = useState<Lang>('en')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const match = document.cookie.match(/(?:^|;\s*)lang=(en|ru|ar)/)
    const initial = (match?.[1] as Lang) || 'en'
    setLang(initial)
    document.documentElement.lang = initial
    document.documentElement.dir = initial === 'ar' ? 'rtl' : 'ltr'
  }, [])

  function switchLang(next: Lang) {
    setLang(next)
    document.cookie = `lang=${next}; path=/; max-age=31536000`
    document.documentElement.lang = next
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr'
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', password }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        setError(ta(lang, 'wrongPassword'))
        return
      }
      router.push('/admin')
      router.refresh()
    } catch {
      setError(ta(lang, 'wrongPassword'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--ring)]">
          Arabian Concierge
        </p>
        <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-0.5">
          {(['en', 'ru', 'ar'] as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => switchLang(l)}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ' +
                (l === lang
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'opacity-70 hover:opacity-100')
              }
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="luxury-modal p-6 sm:p-7">
        <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--ring)]/40 bg-[var(--muted)] text-[var(--ring)]">
          <Lock size={20} />
        </div>
        <h1 className="font-serif-display text-3xl font-semibold">{ta(lang, 'loginTitle')}</h1>
        <p className="mt-1.5 text-xs leading-relaxed opacity-75">{ta(lang, 'loginSub')}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider opacity-75">
              {ta(lang, 'passwordLabel')}
            </span>
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={ta(lang, 'passwordPlaceholder')}
                autoComplete="current-password"
                className="w-full pe-11 text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? ta(lang, 'hidePassword') : ta(lang, 'showPassword')}
                className="absolute inset-y-0 end-2 flex items-center justify-center px-2 opacity-70 transition hover:opacity-100"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {error && (
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="w-full rounded-full bg-[var(--accent)] py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] transition hover:opacity-95 disabled:opacity-50"
          >
            {loading ? ta(lang, 'signingIn') : ta(lang, 'signInBtn')}
          </button>
        </form>
      </div>

      <div className="mt-5 text-center text-xs opacity-70">
        <Link href="/" className="underline">
          ← {ta(lang, 'backToSite')}
        </Link>
      </div>
    </main>
  )
}
