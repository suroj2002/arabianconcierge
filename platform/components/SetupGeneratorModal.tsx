'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, X } from 'lucide-react'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

const CITY_LABEL: Record<MarketId, string> = {
  dubai: 'Dubai',
  riyadh: 'Riyadh',
  jeddah: 'Jeddah',
  doha: 'Doha',
  muscat: 'Muscat',
}

export default function SetupGeneratorModal({ onClose }: { onClose: () => void }) {
  const [market, setMarket] = useState<MarketId>('dubai')
  const [niche, setNiche] = useState<NicheId>('yacht')
  const [lang, setLang] = useState<Lang>('en')
  const [brand, setBrand] = useState('POSEIDON YACHTS')
  const [wa, setWa] = useState('971501234567')
  const [paylink, setPaylink] = useState('')
  const [usdt, setUsdt] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const generatedUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
    const params = new URLSearchParams()
    params.set('market', market)
    if (brand.trim()) params.set('brand', brand.trim())
    if (wa.replace(/\D/g, '')) params.set('wa', wa.replace(/\D/g, ''))
    params.set('lang', lang)
    if (paylink.trim()) params.set('paylink', paylink.trim())
    if (usdt.trim()) params.set('usdt', usdt.trim())
    return `${origin}/${niche}?${params.toString()}`
  }, [market, niche, lang, brand, wa, paylink, usdt])

  const generatedAdminSandboxUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
    const params = new URLSearchParams()
    params.set('sandbox', '1')
    params.set('niche', niche)
    if (brand.trim()) params.set('brand', brand.trim())
    return `${origin}/admin?${params.toString()}`
  }, [niche, brand])

  const step1Message = useMemo(() => {
    const b = brand.trim() || 'your team'
    const c = CITY_LABEL[market]
    if (lang === 'ru') {
      return `Здравствуйте! Увидел ${b} в ${c}. Собрали для вас живую систему мгновенной фиксации слотов (депозит 20% + AI-консьерж 24/7, который отсеивает пустые вопросы и не теряет ночных клиентов). Можно скину персональную ссылку для теста прямо сюда?`
    }
    if (lang === 'ar') {
      return `مرحباً فريق ${b}! جهزنا لكم نظام حجز مباشر وتثبيت مواعيد بعربون 20% مع مساعد ذكي 24/7 خاص بعلامتكم في ${c} لمنع ضياع العملاء الجادين. هل يمكنني إرسال رابط المعاينة المباشر لكم هنا؟`
    }
    return `Hi! Saw ${b} in ${c} and configured a live 20%-deposit slot-lock & 24/7 AI Concierge system under your brand (captures late-night clients & filters tire-kickers automatically). Mind if I drop your live system link here to test?`
  }, [brand, market, lang])

  const step2Message = useMemo(() => {
    const b = brand.trim() || 'your brand'
    if (lang === 'ru') {
      return `Вот ваша рабочая система под брендом ${b}:\n${generatedUrl}\n\nПопробуйте нажать «Забронировать» на любой позиции или спросить AI-консьержа про свободные слоты — слот сразу фиксируется, а оплата идёт напрямую на ваш счёт / платёжную ссылку.`
    }
    if (lang === 'ar') {
      return `تفضل رابط النظام المباشر الخاص بـ ${b}:\n${generatedUrl}\n\nيمكنك تجربة تثبيت موعد فوري بعربون 20% أو اختبار المساعد الذكي — الدفع يذهب مباشرة إلى حسابكم البنكي مع حماية كاملة من الإيصالات الوهمية.`
    }
    return `Here is the live booking & slot-lock system tailored for ${b}:\n${generatedUrl}\n\nTry locking a slot on any item or testing the AI Concierge in the corner — deposits settle straight to your own Ziina / Stripe / payment link with bank-SMS verification.`
  }, [brand, generatedUrl, lang])

  function copyText(key: string, text: string) {
    navigator.clipboard?.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1800)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
      dir="ltr"
      onClick={onClose}
    >
      <div
        className="luxury-modal flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between border-b border-[var(--border)] px-6 py-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--ring)]">
              Private Agency Tool (?setup=1)
            </p>
            <h2 className="font-serif-display mt-1 text-2xl font-semibold">
              5-Second Branded Live System & Safe +7 Outreach Generator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--border)] p-2"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">

        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <label>
            <span className="mb-1 block font-bold uppercase opacity-70">1. GCC Market</span>
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value as MarketId)}
              className="w-full"
            >
              <option value="dubai">Dubai (UAE · AED · 5%)</option>
              <option value="riyadh">Riyadh (KSA · SAR · 15%)</option>
              <option value="jeddah">Jeddah (KSA · SAR · 15%)</option>
              <option value="doha">Doha (Qatar · QAR · 0%)</option>
              <option value="muscat">Muscat (Oman · OMR · 5%)</option>
            </select>
          </label>

          <label>
            <span className="mb-1 block font-bold uppercase opacity-70">2. Vertical (4-in-1)</span>
            <select
              value={niche}
              onChange={(e) => setNiche(e.target.value as NicheId)}
              className="w-full"
            >
              <option value="yacht">Superyacht Charter (/yacht)</option>
              <option value="chauffeur">VIP Chauffeur & Umrah (/chauffeur)</option>
              <option value="rental">Exotic Supercar Rental (/rental)</option>
              <option value="stays">Private Villas & Stays (/stays)</option>
            </select>
          </label>

          <label>
            <span className="mb-1 block font-bold uppercase opacity-70">3. Default Language</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              className="w-full"
            >
              <option value="en">English (EN)</option>
              <option value="ar">Arabic RTL (AR)</option>
              <option value="ru">Russian (RU)</option>
            </select>
          </label>

          <label className="sm:col-span-1">
            <span className="mb-1 block font-bold uppercase opacity-70">4. Operator Brand</span>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. POSEIDON YACHTS"
              className="w-full"
            />
          </label>

          <label className="sm:col-span-1">
            <span className="mb-1 block font-bold uppercase opacity-70">5. Operator WhatsApp</span>
            <input
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="971501234567"
              className="w-full"
            />
          </label>

          <label className="sm:col-span-1">
            <span className="mb-1 block font-bold uppercase opacity-70">6. Payment Link (Opt.)</span>
            <input
              value={paylink}
              onChange={(e) => setPaylink(e.target.value)}
              placeholder="https://pay.ziina.com/..."
              className="w-full"
            />
          </label>

          <label className="sm:col-span-3">
            <span className="mb-1 block font-bold uppercase opacity-70">7. USDT TRC20 Wallet (Opt.)</span>
            <input
              value={usdt}
              onChange={(e) => setUsdt(e.target.value)}
              placeholder="T... (TRON TRC20 wallet address)"
              className="w-full"
            />
          </label>
        </div>

        <div className="mt-5 space-y-3 text-xs">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-bold text-[var(--ring)]">Branded Live System URL</span>
              <div className="flex items-center gap-2">
                <a
                  href={generatedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  Open <ExternalLink size={12} />
                </a>
                <button
                  type="button"
                  onClick={() => copyText('url', generatedUrl)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 font-bold text-[var(--accent-foreground)]"
                >
                  {copiedKey === 'url' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedKey === 'url' ? 'Copied' : 'Copy URL'}
                </button>
              </div>
            </div>
            <p className="break-all font-mono text-[11px] opacity-80">{generatedUrl}</p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-bold text-[var(--ring)]">Isolated Broker Admin Sandbox URL (No Password · Safe)</span>
              <div className="flex items-center gap-2">
                <a
                  href={generatedAdminSandboxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  Open <ExternalLink size={12} />
                </a>
                <button
                  type="button"
                  onClick={() => copyText('admin_url', generatedAdminSandboxUrl)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 font-bold text-[var(--accent-foreground)]"
                >
                  {copiedKey === 'admin_url' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedKey === 'admin_url' ? 'Copied' : 'Copy Admin URL'}
                </button>
              </div>
            </div>
            <p className="break-all font-mono text-[11px] opacity-80">{generatedAdminSandboxUrl}</p>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-bold text-emerald-500">
                Step 1 Message (NO LINK — Safe for +7 WhatsApp Anti-Ban!)
              </span>
              <button
                type="button"
                onClick={() => copyText('s1', step1Message)}
                className="inline-flex items-center gap-1 font-bold text-emerald-500 underline"
              >
                {copiedKey === 's1' ? 'Copied!' : 'Copy Step 1'}
              </button>
            </div>
            <p className="leading-relaxed opacity-85">{step1Message}</p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)] p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-bold">Step 2 Message (Send after operator replies &ldquo;Yes / Send&rdquo;)</span>
              <button
                type="button"
                onClick={() => copyText('s2', step2Message)}
                className="inline-flex items-center gap-1 font-bold text-[var(--ring)] underline"
              >
                {copiedKey === 's2' ? 'Copied!' : 'Copy Step 2'}
              </button>
            </div>
            <p className="whitespace-pre-line leading-relaxed opacity-85">{step2Message}</p>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
