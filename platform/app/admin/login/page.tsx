'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { getSupabaseBrowserClient, isBrowserSupabaseConfigured } from '@/lib/supabase/client'

export default function AdminLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const configured = isBrowserSupabaseConfigured()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const supabase = getSupabaseBrowserClient()
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw signInError
      router.push('/admin')
      router.refresh()
    } catch (err: any) {
      setError(err?.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--ring)]">
        Arabian Concierge · Operator Desk
      </p>
      <h1 className="font-serif-display mt-1 text-4xl font-semibold">Operator Sign In</h1>
      <p className="mt-2 text-sm opacity-75">
        Manage live slot locks, verify deposits, and configure your direct Ziina / Stripe / Payment Link shield.
      </p>

      {!configured && (
        <div className="mt-5 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs leading-relaxed">
          <b>Database Auth Note:</b> Public live booking, 15-minute holds, and AI Concierge already work out-of-the-box. To activate multi-operator accounts here, add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel / <code>.env.local</code> and run <code>supabase/schema.sql</code>.
        </div>
      )}

      <form onSubmit={submit} className="luxury-card mt-6 space-y-3 p-6">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-70">
            Operator Email
          </span>
          <input
            required
            type="email"
            dir="ltr"
            className="w-full text-left"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-70">
            Password
          </span>
          <input
            required
            type="password"
            dir="ltr"
            className="w-full text-left"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-xs text-rose-400">
            {error}
          </p>
        )}
        <button
          disabled={loading || !configured}
          className="w-full rounded-full bg-[var(--accent)] py-3 text-sm font-bold uppercase tracking-wider text-[var(--accent-foreground)] disabled:opacity-50"
        >
          {loading ? 'Signing in…' : 'Sign In to Dashboard'}
        </button>
      </form>

      <div className="mt-5 text-center text-xs opacity-70">
        <Link href="/" className="underline">
          ← Return to Live Booking Front
        </Link>
      </div>
    </main>
  )
}
