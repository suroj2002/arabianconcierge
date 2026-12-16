'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getSupabaseBrowserClient, isBrowserSupabaseConfigured } from '@/lib/supabase/client'
import { getCurrencyDivisor } from '@/lib/utils/price'

function formatItemMoney(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency || 'AED')
  const major = (amountCents || 0) / divisor
  return `${major.toLocaleString('en-US', {
    minimumFractionDigits: divisor === 1000 ? 2 : 0,
    maximumFractionDigits: divisor === 1000 ? 2 : 0,
  })} ${currency || 'AED'}`
}

export default function AdminItemsPage() {
  const [items, setItems] = useState<any[]>([])
  const [name, setName] = useState('')
  const [category, setCategory] = useState('superyacht')
  const [currency, setCurrency] = useState<'AED' | 'SAR' | 'QAR' | 'OMR'>('AED')
  const [priceMajor, setPriceMajor] = useState('')
  const [specs, setSpecs] = useState('')
  const [imageUrl, setImageUrl] = useState('/images/yacht-hero.webp')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const authRes = await fetch('/api/admin/auth', { cache: 'no-store' })
      const authJson = await authRes.json().catch(() => null)
      if (!authRes.ok || !authJson?.data?.authenticated) {
        window.location.href = '/admin/login'
        return
      }
    } catch {
      window.location.href = '/admin/login'
      return
    }
    if (!isBrowserSupabaseConfigured()) {
      window.location.href = '/admin'
      return
    }
    setLoading(true)
    try {
      const supabase = getSupabaseBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        window.location.href = '/admin/login'
        return
      }
      const res = await fetch('/api/admin/items')
      const json = await res.json().catch(() => null)
      if (json?.data) setItems(json.data)
      else setMsg(json?.error || 'Could not load catalog items')
    } catch {
      setMsg('Database connection not configured yet.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function createItem(e: React.FormEvent) {
    e.preventDefault()
    setMsg('')
    const price = Number(priceMajor.replace(',', '.'))
    if (!price || price <= 0) {
      setMsg('Enter a valid positive rate')
      return
    }

    const divisor = getCurrencyDivisor(currency)
    const vatRate = currency === 'SAR' ? 0.15 : currency === 'QAR' ? 0 : 0.05
    const specText = specs || name

    const res = await fetch('/api/admin/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        category,
        tag: { en: 'Verified Direct', ru: 'Прямой оператор', ar: 'مشغّل مباشر' },
        specs: { en: specText, ru: specText, ar: specText },
        amenities: { en: [], ru: [], ar: [] },
        images: imageUrl ? { hero: imageUrl, gallery: [], thumb: imageUrl } : {},
        basePriceCents: Math.round(price * divisor),
        currency,
        vatRate,
        unitsTotal: 1,
        unitsAvailable: 1,
      }),
    })
    const json = await res.json().catch(() => null)
    if (res.ok && json?.success) {
      setMsg('Fleet item added to live catalog.')
      setName('')
      setPriceMajor('')
      setSpecs('')
      load()
    } else {
      setMsg(json?.error || 'Failed to add item')
    }
  }

  async function toggleStatus(item: any) {
    const nextStatus = item.status === 'available' ? 'booked' : 'available'
    await fetch(`/api/admin/items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    })
    load()
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ring)]">
            Live Fleet & Availability Control
          </p>
          <h1 className="font-serif-display text-4xl font-semibold">Fleet Catalog</h1>
        </div>
        <Link
          href="/admin"
          className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-xs font-bold"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <form onSubmit={createItem} className="luxury-card mt-6 grid gap-3 p-5 md:grid-cols-3">
        <label className="text-xs">
          <span className="mb-1 block font-bold uppercase opacity-70">Model / Property Name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full"
            placeholder="Majesty 85ft Superyacht"
          />
        </label>

        <label className="text-xs">
          <span className="mb-1 block font-bold uppercase opacity-70">Base Rate</span>
          <input
            required
            inputMode="decimal"
            dir="ltr"
            value={priceMajor}
            onChange={(e) => setPriceMajor(e.target.value)}
            className="w-full text-left"
            placeholder="1760"
          />
        </label>

        <label className="text-xs">
          <span className="mb-1 block font-bold uppercase opacity-70">Currency</span>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as any)}
            className="w-full"
          >
            <option value="AED">AED (UAE · 5% VAT)</option>
            <option value="SAR">SAR (Saudi · 15% VAT)</option>
            <option value="QAR">QAR (Qatar · 0% Tax)</option>
            <option value="OMR">OMR (Oman · 3-dec · 5% VAT)</option>
          </select>
        </label>

        <label className="text-xs">
          <span className="mb-1 block font-bold uppercase opacity-70">Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full"
          >
            <option value="superyacht">Superyacht / Marine</option>
            <option value="first-class">VIP Chauffeur</option>
            <option value="supercar">Exotic Supercar</option>
            <option value="beach-villa">Luxury Villa / Penthouse</option>
          </select>
        </label>

        <label className="text-xs md:col-span-2">
          <span className="mb-1 block font-bold uppercase opacity-70">Key Specs</span>
          <input
            value={specs}
            onChange={(e) => setSpecs(e.target.value)}
            className="w-full"
            placeholder="85 ft · 4 VIP cabins · Jacuzzi · Licensed Captain & Crew"
          />
        </label>

        <label className="text-xs md:col-span-3">
          <span className="mb-1 block font-bold uppercase opacity-70">
            Photo Path or URL (/images/... or https://...)
          </span>
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            dir="ltr"
            className="w-full text-left"
            placeholder="/images/yacht-hero.webp"
          />
        </label>

        {msg && (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3 text-xs md:col-span-3">
            {msg}
          </p>
        )}

        <button className="rounded-full bg-[var(--accent)] py-3 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] md:col-span-3">
          Add to Live Fleet
        </button>
      </form>

      <h2 className="font-serif-display mt-10 text-3xl font-semibold">Active Fleet</h2>
      {loading ? (
        <p className="mt-3 text-sm opacity-70">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm opacity-70">No items added yet.</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {items
            .filter((i) => i.status !== 'inactive')
            .map((item) => (
              <article key={item.id} className="luxury-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={
                        'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ' +
                        (item.status === 'available'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-amber-500/15 text-amber-400')
                      }
                    >
                      {item.status}
                    </span>
                    <span className="text-xs opacity-60">
                      {item.units_available}/{item.units_total} open
                    </span>
                  </div>
                  <p className="mt-2 font-serif-display text-xl font-semibold">{item.name}</p>
                  <p className="mt-1 text-sm font-bold">
                    <bdi dir="ltr">{formatItemMoney(item.base_price_cents, item.currency)}</bdi>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleStatus(item)}
                  className="mt-4 w-full rounded-full border border-[var(--border)] py-2 text-xs font-bold transition hover:border-[var(--ring)]"
                >
                  {item.status === 'available'
                    ? '🔒 Lock Slot (Mark Reserved)'
                    : '🔓 Unlock Slot (Mark Available)'}
                </button>
              </article>
            ))}
        </div>
      )}
    </main>
  )
}
