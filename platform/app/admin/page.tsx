'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react'
import { getSupabaseBrowserClient, isBrowserSupabaseConfigured } from '@/lib/supabase/client'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import { ta } from '@/lib/i18n-admin'
import {
  computeCallAnalytics,
  getSeedVoiceCalls,
  type CallAnalyticsSummary,
  type VoiceCallRecord,
} from '@/lib/voice-calls-store'
import AdminCallCenterView from '@/components/AdminCallCenterView'
import AdminAiBillingView from '@/components/AdminAiBillingView'
import AdminTrialsView from '@/components/AdminTrialsView'
import { trackTrialStep } from '@/lib/trial-client'
import type { Lang, MarketId, NicheId, OperatorPaymentMode } from '@/lib/types/database'

type AdminTab = 'analytics' | 'ai_billing' | 'calls' | 'bookings' | 'fleet' | 'trials' | 'settings' | 'security'

type BookingRow = {
  id: string
  item_id: string
  customer_name: string
  customer_phone: string
  start_date: string
  start_time: string
  total_cents: number
  deposit_cents: number
  currency: string
  payment_status: string
  extra_info?: string | null
  created_at: string
  items?: { name?: string } | null
}

type FleetRow = {
  id: string
  name: string
  category: string
  base_price_cents: number
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  status: 'available' | 'booked' | 'inactive'
  units_total: number
  units_available: number
  specs?: { en?: string; ru?: string; ar?: string }
  images?: { hero?: string }
}

type OperatorSettings = {
  brand_name: string
  market: MarketId
  niche: NicheId
  whatsapp: string
  telegram_chat_id: string
  payment_mode: OperatorPaymentMode
  payment_link_url: string
  usdt_trc20_wallet: string
  usdt_bep20_wallet: string
  telegram_bot_username?: string
}

const SANDBOX_STORAGE_KEY = 'arabian_concierge_admin_sandbox_v2'

function formatAdminMoney(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency || 'AED')
  const major = (amountCents || 0) / divisor
  return `${major.toLocaleString('en-US', {
    minimumFractionDigits: divisor === 1000 ? 2 : 0,
    maximumFractionDigits: divisor === 1000 ? 2 : 0,
  })} ${currency || 'AED'}`
}

function getInitialSandboxData(
  nicheId: NicheId = 'yacht',
  brandOverride?: string
): {
  operator: OperatorSettings
  fleet: FleetRow[]
  bookings: BookingRow[]
} {
  const fb = getFallbackCatalog(nicheId, 'dubai')
  const fleet: FleetRow[] = fb.items.map((it) => ({
    id: it.id,
    name: it.name,
    category: it.category,
    base_price_cents: it.basePriceCents,
    currency: it.currency,
    status: it.status,
    units_total: 1,
    units_available: it.unitsAvailable,
    specs: it.specs,
    images: { hero: it.image },
  }))

  const bookings: BookingRow[] = []

  return {
    operator: {
      brand_name: brandOverride?.trim() || fb.niche.defaultBrand,
      market: 'dubai',
      niche: nicheId,
      whatsapp: '',
      telegram_chat_id: '',
      payment_mode: 'payment_link',
      payment_link_url: '',
      usdt_trc20_wallet: '',
      usdt_bep20_wallet: '',
    },
    fleet,
    bookings,
  }
}

export default function AdminDashboardPage() {
  const router = useRouter()
  const [lang, setLang] = useState<Lang>('en')
  const [tab, setTab] = useState<AdminTab>('analytics')
  const [sandboxMode, setSandboxMode] = useState(false)
  const [isPublicVisitorSandbox, setIsPublicVisitorSandbox] = useState(false)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'awaiting' | 'locked' | 'released'>('all')

  const [voiceCalls, setVoiceCalls] = useState<VoiceCallRecord[]>(() => getSeedVoiceCalls())
  const [callAnalytics, setCallAnalytics] = useState<CallAnalyticsSummary>(() =>
    computeCallAnalytics(getSeedVoiceCalls())
  )
  const [apiReadiness, setApiReadiness] = useState({
    geminiLive: true,
    vapiVoice: false,
    elevenLabs: false,
    twilioTelephony: false,
    whatsappCloud: false,
    nowPaymentsCrypto: false,
  })

  const [bookings, setBookings] = useState<BookingRow[]>([])
  const [fleet, setFleet] = useState<FleetRow[]>([])
  const [operator, setOperator] = useState<OperatorSettings>({
    brand_name: 'AZURE SUPERYACHTS',
    market: 'dubai',
    niche: 'yacht',
    whatsapp: '',
    telegram_chat_id: '',
    payment_mode: 'payment_link',
    payment_link_url: '',
    usdt_trc20_wallet: '',
    usdt_bep20_wallet: '',
  })
  const [tgTestStatus, setTgTestStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [tgTesting, setTgTesting] = useState(false)

  // Manual booking form
  const [showManual, setShowManual] = useState(false)
  const [manualForm, setManualForm] = useState({
    customer_name: '',
    customer_phone: '',
    item_id: '',
    start_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    start_time: '17:00',
  })

  // Fleet add/edit form
  const [editingId, setEditingId] = useState<string | null>(null)
  const [itemForm, setItemForm] = useState({
    name: '',
    priceMajor: '',
    currency: 'AED' as 'AED' | 'SAR' | 'QAR' | 'OMR',
    category: 'superyacht',
    specs: '',
    photoUrl: '/images/yacht-hero.webp',
  })

  const [notice, setNotice] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedEmbed, setCopiedEmbed] = useState(false)
  const [gatewayStatus, setGatewayStatus] = useState({
    stripe: false,
    ziina: false,
    supabase: false,
    telegramBot: false,
    usdtEnv: false,
  })

  // Security / Change Password state (with eye toggles on every field)
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false })
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState('')
  const [pwSaving, setPwSaving] = useState(false)

  // Sync admin UI language with cookie + document dir
  useEffect(() => {
    const match = document.cookie.match(/(?:^|;\s*)lang=(en|ru|ar)/)
    const initialLang = (match?.[1] as Lang) || 'en'
    setLang(initialLang)
    document.documentElement.lang = initialLang
    document.documentElement.dir = initialLang === 'ar' ? 'rtl' : 'ltr'
  }, [])

  function switchAdminLang(nextLang: Lang) {
    setLang(nextLang)
    document.cookie = `lang=${nextLang}; path=/; max-age=31536000`
    document.documentElement.lang = nextLang
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr'
  }

  function persistSandbox(nextOp: OperatorSettings, nextFleet: FleetRow[], nextBookings: BookingRow[]) {
    const storageKey = isPublicVisitorSandbox
      ? `ac_visitor_sandbox_${nextOp.niche}_v2`
      : SANDBOX_STORAGE_KEY
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ operator: nextOp, fleet: nextFleet, bookings: nextBookings })
      )
    } catch {}
    // Never write visitor ?sandbox=1 demo edits to global cloud state!
    if (isPublicVisitorSandbox) return
    // Master Admin only: persist fleet & bookings globally to private cloud storage
    fetch('/api/admin/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fleet: nextFleet, bookings: nextBookings }),
    }).catch(() => {})
  }

  const loadAll = useCallback(async () => {
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const urlSandbox = params?.get('sandbox') === '1'
    const rawNiche = params?.get('niche')
    const urlNiche: NicheId =
      rawNiche === 'yacht' || rawNiche === 'rental' || rawNiche === 'stays' || rawNiche === 'chauffeur'
        ? rawNiche
        : 'yacht'
    const urlBrand = params?.get('brand') || undefined

    // 0. Public Visitor Self-Test Sandbox (?sandbox=1): 100% browser-isolated, zero master auth or cloud writes
    if (urlSandbox) {
      setIsPublicVisitorSandbox(true)
      setSandboxMode(true)
      trackTrialStep('sandbox_admin', { detail: urlNiche, lang })
      const visitorKey = `ac_visitor_sandbox_${urlNiche}_v2`
      try {
        const saved = localStorage.getItem(visitorKey)
        if (saved) {
          const parsed = JSON.parse(saved)
          const seedInit = getInitialSandboxData(urlNiche, urlBrand)
          setOperator({
            ...seedInit.operator,
            ...(parsed.operator || {}),
            niche: urlNiche,
            brand_name: urlBrand?.trim() || parsed.operator?.brand_name || seedInit.operator.brand_name,
          })
          setFleet(
            Array.isArray(parsed.fleet) && parsed.fleet.length > 0 ? parsed.fleet : seedInit.fleet
          )
          setBookings(
            Array.isArray(parsed.bookings) && parsed.bookings.length > 0
              ? parsed.bookings
              : seedInit.bookings
          )
          setLoading(false)
          return
        }
      } catch {}
      const initVisitor = getInitialSandboxData(urlNiche, urlBrand)
      setOperator(initVisitor.operator)
      setFleet(initVisitor.fleet)
      setBookings(initVisitor.bookings)
      setLoading(false)
      return
    }

    // 1. Master Admin: Always enforce server-side admin password authentication first
    try {
      const authRes = await fetch('/api/admin/auth', { cache: 'no-store' })
      const authJson = await authRes.json().catch(() => null)
      if (!authRes.ok || !authJson?.data?.authenticated) {
        router.replace('/admin/login')
        return
      }
      if (authJson?.data?.gateways) {
        setGatewayStatus(authJson.data.gateways)
      }
    } catch {
      router.replace('/admin/login')
      return
    }

    // Load recorded AI voice calls & conversion analytics
    try {
      const cRes = await fetch('/api/admin/calls', { cache: 'no-store' })
      const cJson = await cRes.json().catch(() => null)
      if (cRes.ok && cJson?.data?.calls) {
        setVoiceCalls(cJson.data.calls)
        if (cJson.data.analytics) setCallAnalytics(cJson.data.analytics)
        if (cJson.data.apiReadiness) setApiReadiness(cJson.data.apiReadiness)
      }
    } catch {}

    if (!isBrowserSupabaseConfigured()) {
      setSandboxMode(true)
      // Always pull server-side runtime settings + synced fleet/bookings in parallel
      // so changes saved on desktop appear immediately on mobile & every device.
      let serverSettings: Partial<OperatorSettings> | null = null
      let serverState: { fleet?: FleetRow[]; bookings?: BookingRow[] } | null = null
      try {
        const [sRes, stRes] = await Promise.all([
          fetch('/api/admin/settings', { cache: 'no-store' }),
          fetch('/api/admin/state', { cache: 'no-store' }),
        ])
        const [sJson, stJson] = await Promise.all([
          sRes.json().catch(() => null),
          stRes.json().catch(() => null),
        ])
        if (sRes.ok && sJson?.data) serverSettings = sJson.data
        if (stRes.ok && stJson?.data) serverState = stJson.data
      } catch {}

      try {
        const saved = localStorage.getItem(SANDBOX_STORAGE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved)
          const mergedOp: OperatorSettings = {
            ...parsed.operator,
            ...(serverSettings || {}),
            usdt_bep20_wallet: serverSettings?.usdt_bep20_wallet ?? parsed.operator?.usdt_bep20_wallet ?? '',
          }
          const mergedFleet =
            Array.isArray(serverState?.fleet) && serverState.fleet.length > 0
              ? serverState.fleet
              : parsed.fleet
          const mergedBookings = Array.isArray(serverState?.bookings)
            ? serverState.bookings
            : parsed.bookings || []
          setOperator(mergedOp)
          setFleet(mergedFleet)
          setBookings(mergedBookings)
          setLoading(false)
          return
        }
      } catch {}
      const init = getInitialSandboxData()
      const initOp = { ...init.operator, ...(serverSettings || {}) }
      const initFleet =
        Array.isArray(serverState?.fleet) && serverState.fleet.length > 0
          ? serverState.fleet
          : init.fleet
      const initBookings =
        Array.isArray(serverState?.bookings) && serverState.bookings.length > 0
          ? serverState.bookings
          : init.bookings
      setOperator(initOp)
      setFleet(initFleet)
      setBookings(initBookings)
      setLoading(false)
      return
    }

    try {
      const supabase = getSupabaseBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/admin/login')
        return
      }

      const [bookingsRes, itemsRes, opRes] = await Promise.all([
        fetch('/api/admin/bookings?page=1&pageSize=50'),
        fetch('/api/admin/items'),
        fetch('/api/admin/operator'),
      ])
      const [bJson, iJson, oJson] = await Promise.all([
        bookingsRes.json().catch(() => null),
        itemsRes.json().catch(() => null),
        opRes.json().catch(() => null),
      ])

      if (bJson?.data) setBookings(bJson.data)
      if (iJson?.data) setFleet(iJson.data.filter((x: FleetRow) => x.status !== 'inactive'))
      if (oJson?.data) {
        setOperator({
          brand_name: oJson.data.brand_name || '',
          market: (oJson.data.market as MarketId) || 'dubai',
          niche: (oJson.data.niche as NicheId) || 'yacht',
          whatsapp: oJson.data.whatsapp || '',
          telegram_chat_id: oJson.data.telegram_chat_id || '',
          payment_mode: oJson.data.payment_mode || 'payment_link',
          payment_link_url: oJson.data.payment_link_url || '',
          usdt_trc20_wallet: oJson.data.usdt_trc20_wallet || '',
          usdt_bep20_wallet: oJson.data.usdt_bep20_wallet || '',
        })
      }
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const flashNotice = (text: string) => {
    setNotice(text)
    setTimeout(() => setNotice(''), 2600)
  }

  // Booking actions
  async function handleBookingAction(bookingId: string, action: 'confirm' | 'cancel' | 'refund') {
    if (action === 'refund' && !isPublicVisitorSandbox) {
      if (!window.confirm(ta(lang, 'refundConfirm'))) return
      const refundRes = await fetch(`/api/admin/bookings/${bookingId}/refund`, { method: 'POST' })
      const refundJson = await refundRes.json().catch(() => null)
      if (refundRes.ok) {
        if (sandboxMode) {
          const nextBookings = bookings.map((b) =>
            b.id === bookingId ? { ...b, payment_status: 'refunded' } : b
          )
          setBookings(nextBookings)
          try {
            localStorage.setItem(
              SANDBOX_STORAGE_KEY,
              JSON.stringify({ operator, fleet, bookings: nextBookings })
            )
          } catch {}
        } else {
          loadAll()
        }
        const modeLabel =
          refundJson?.data?.refundMode === 'stripe'
            ? `Stripe refund (${refundJson.data.refundId})`
            : ta(lang, 'savedOk')
        flashNotice(modeLabel)
      } else {
        flashNotice(refundJson?.error || 'Refund failed')
      }
      return
    }
    if (sandboxMode) {
      const nextBookings = bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              payment_status:
                action === 'confirm' ? 'deposit_paid' : action === 'refund' ? 'refunded' : 'cancelled',
            }
          : b
      )
      setBookings(nextBookings)
      persistSandbox(operator, fleet, nextBookings)
      flashNotice(ta(lang, 'savedOk'))
      return
    }
    const res = await fetch(`/api/admin/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    if (res.ok) {
      flashNotice(ta(lang, 'savedOk'))
      loadAll()
    }
  }

  async function addManualBooking(e: React.FormEvent) {
    e.preventDefault()
    const targetItem = fleet.find((f) => f.id === manualForm.item_id) || fleet[0]
    if (!targetItem) return

    const newRow: BookingRow = {
      id: `man-${Date.now().toString(36)}`,
      item_id: targetItem.id,
      customer_name: manualForm.customer_name,
      customer_phone: manualForm.customer_phone,
      start_date: manualForm.start_date,
      start_time: manualForm.start_time,
      total_cents: targetItem.base_price_cents * 2,
      deposit_cents: Math.round(targetItem.base_price_cents * 2 * 0.2),
      currency: targetItem.currency,
      payment_status: 'deposit_paid',
      created_at: new Date().toISOString(),
      items: { name: targetItem.name },
    }

    if (sandboxMode) {
      const nextBookings = [newRow, ...bookings]
      const nextFleet = fleet.map((f) =>
        f.id === targetItem.id ? { ...f, status: 'booked' as const, units_available: 0 } : f
      )
      setBookings(nextBookings)
      setFleet(nextFleet)
      persistSandbox(operator, nextFleet, nextBookings)
      setShowManual(false)
      setManualForm({ ...manualForm, customer_name: '', customer_phone: '' })
      flashNotice(ta(lang, 'savedOk'))
      return
    }

    // DB mode: create an availability block via /api/admin/availability
    await fetch('/api/admin/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId: targetItem.id,
        startDate: manualForm.start_date,
        endDate: manualForm.start_date,
        startTime: manualForm.start_time,
        reason: 'booked',
        notes: `${manualForm.customer_name} (${manualForm.customer_phone})`,
      }),
    })
    setShowManual(false)
    flashNotice(ta(lang, 'savedOk'))
    loadAll()
  }

  // Fleet CRUD actions
  async function saveFleetItem(e: React.FormEvent) {
    e.preventDefault()
    const rate = Number(itemForm.priceMajor.replace(',', '.'))
    if (!rate || rate <= 0) return

    const divisor = getCurrencyDivisor(itemForm.currency)
    const cents = Math.round(rate * divisor)
    const vatRate = itemForm.currency === 'SAR' ? 0.15 : itemForm.currency === 'QAR' ? 0 : 0.05
    const specsObj = { en: itemForm.specs || itemForm.name, ru: itemForm.specs || itemForm.name, ar: itemForm.specs || itemForm.name }

    if (sandboxMode) {
      let nextFleet: FleetRow[]
      if (editingId) {
        nextFleet = fleet.map((f) =>
          f.id === editingId
            ? {
                ...f,
                name: itemForm.name,
                category: itemForm.category,
                base_price_cents: cents,
                currency: itemForm.currency,
                specs: specsObj,
                images: { hero: itemForm.photoUrl || '/images/yacht-hero.webp' },
              }
            : f
        )
      } else {
        const added: FleetRow = {
          id: `item-${Date.now().toString(36)}`,
          name: itemForm.name,
          category: itemForm.category,
          base_price_cents: cents,
          currency: itemForm.currency,
          status: 'available',
          units_total: 1,
          units_available: 1,
          specs: specsObj,
          images: { hero: itemForm.photoUrl || '/images/yacht-hero.webp' },
        }
        nextFleet = [added, ...fleet]
      }
      setFleet(nextFleet)
      persistSandbox(operator, nextFleet, bookings)
      setEditingId(null)
      setItemForm({ name: '', priceMajor: '', currency: itemForm.currency, category: itemForm.category, specs: '', photoUrl: '/images/yacht-hero.webp' })
      flashNotice(ta(lang, 'savedOk'))
      return
    }

    if (editingId) {
      await fetch(`/api/admin/items/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: itemForm.name,
          category: itemForm.category,
          base_price_cents: cents,
          currency: itemForm.currency,
          specs: specsObj,
          images: { hero: itemForm.photoUrl, gallery: [], thumb: itemForm.photoUrl },
        }),
      })
    } else {
      await fetch('/api/admin/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: itemForm.name,
          category: itemForm.category,
          tag: { en: 'Verified Direct', ru: 'Прямой оператор', ar: 'مشغّل مباشر' },
          specs: specsObj,
          amenities: { en: [], ru: [], ar: [] },
          images: { hero: itemForm.photoUrl, gallery: [], thumb: itemForm.photoUrl },
          basePriceCents: cents,
          currency: itemForm.currency,
          vatRate,
          unitsTotal: 1,
          unitsAvailable: 1,
        }),
      })
    }
    setEditingId(null)
    setItemForm({ name: '', priceMajor: '', currency: itemForm.currency, category: itemForm.category, specs: '', photoUrl: '/images/yacht-hero.webp' })
    flashNotice(ta(lang, 'savedOk'))
    loadAll()
  }

  async function toggleFleetStatus(item: FleetRow) {
    const nextStatus: 'available' | 'booked' = item.status === 'available' ? 'booked' : 'available'
    if (sandboxMode) {
      const nextFleet = fleet.map((f) =>
        f.id === item.id
          ? { ...f, status: nextStatus, units_available: nextStatus === 'available' ? 1 : 0 }
          : f
      )
      setFleet(nextFleet)
      persistSandbox(operator, nextFleet, bookings)
      return
    }
    await fetch(`/api/admin/items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    })
    loadAll()
  }

  async function deleteFleetItem(itemId: string) {
    if (sandboxMode) {
      const nextFleet = fleet.filter((f) => f.id !== itemId)
      setFleet(nextFleet)
      persistSandbox(operator, nextFleet, bookings)
      flashNotice(ta(lang, 'savedOk'))
      return
    }
    await fetch(`/api/admin/items/${itemId}`, { method: 'DELETE' })
    flashNotice(ta(lang, 'savedOk'))
    loadAll()
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    if (isPublicVisitorSandbox) {
      persistSandbox(operator, fleet, bookings)
      flashNotice(ta(lang, 'savedOk'))
      return
    }
    // Master Admin: Save to server-side runtime settings API so live storefront immediately receives wallets & Telegram ID!
    try {
      await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(operator),
      })
    } catch {}
    if (sandboxMode) {
      persistSandbox(operator, fleet, bookings)
      flashNotice(ta(lang, 'savedOk'))
      return
    }
    const res = await fetch('/api/admin/operator', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(operator),
    })
    if (res.ok) flashNotice(ta(lang, 'savedOk'))
  }

  async function testTelegramConnection() {
    setTgTesting(true)
    setTgTestStatus(null)
    try {
      const res = await fetch('/api/admin/telegram-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: operator.telegram_chat_id }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success) {
        setTgTestStatus({ ok: true, text: json.data?.message || 'Test message sent to Telegram!' })
      } else {
        setTgTestStatus({ ok: false, text: json?.error || 'Could not send Telegram test message.' })
      }
    } catch {
      setTgTestStatus({ ok: false, text: 'Network error testing Telegram.' })
    } finally {
      setTgTesting(false)
    }
  }

  async function signOut() {
    await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => {})
    if (!sandboxMode && isBrowserSupabaseConfigured()) {
      const supabase = getSupabaseBrowserClient()
      await supabase.auth.signOut().catch(() => {})
    }
    router.push('/admin/login')
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setPwError('')
    setPwSuccess('')
    if (pwForm.next.length < 6) {
      setPwError(ta(lang, 'passwordTooShort'))
      return
    }
    if (pwForm.next !== pwForm.confirm) {
      setPwError(ta(lang, 'passwordMismatch'))
      return
    }
    setPwSaving(true)
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_password',
          currentPassword: pwForm.current,
          newPassword: pwForm.next,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        setPwError(json?.error || ta(lang, 'wrongPassword'))
        return
      }
      setPwForm({ current: '', next: '', confirm: '' })
      setPwSuccess(ta(lang, 'passwordUpdated'))
    } finally {
      setPwSaving(false)
    }
  }

  const liveBrandedUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
    const params = new URLSearchParams()
    params.set('market', operator.market)
    if (operator.brand_name.trim()) params.set('brand', operator.brand_name.trim())
    const digits = operator.whatsapp.replace(/\D/g, '')
    if (digits) params.set('wa', digits)
    params.set('lang', lang)
    if (operator.payment_link_url.trim()) params.set('paylink', operator.payment_link_url.trim())
    if (operator.usdt_trc20_wallet.trim()) params.set('usdt', operator.usdt_trc20_wallet.trim())
    return `${origin}/${operator.niche}?${params.toString()}`
  }, [operator, lang])

  const filteredBookings = useMemo(() => {
    if (filter === 'awaiting') {
      return bookings.filter((b) => ['awaiting_verification', 'pending'].includes(b.payment_status))
    }
    if (filter === 'locked') {
      return bookings.filter((b) => ['deposit_paid', 'full_paid'].includes(b.payment_status))
    }
    if (filter === 'released') {
      return bookings.filter((b) => ['cancelled', 'refunded'].includes(b.payment_status))
    }
    return bookings
  }, [bookings, filter])

  const counts = {
    totalItems: fleet.length,
    availItems: fleet.filter((f) => f.status === 'available').length,
    awaiting: bookings.filter((b) => ['awaiting_verification', 'pending'].includes(b.payment_status)).length,
    locked: bookings.filter((b) => ['deposit_paid', 'full_paid'].includes(b.payment_status)).length,
  }

  function exportAdminCsv() {
    const header = ['Type', 'ID', 'Client', 'Phone', 'Model', 'Date/Time', 'Total', 'Deposit (20%)', 'Currency', 'Status/Outcome']
    const rows: string[][] = [
      ...bookings.map((b) => {
        const div = getCurrencyDivisor(b.currency)
        return [
          'BOOKING',
          b.id,
          b.customer_name,
          b.customer_phone,
          b.items?.name || b.item_id,
          `${b.start_date} ${b.start_time}`,
          String(b.total_cents / div),
          String(b.deposit_cents / div),
          b.currency,
          b.payment_status,
        ]
      }),
      ...voiceCalls.map((c) => {
        const div = getCurrencyDivisor(c.currency)
        return [
          'VOICE_CALL',
          c.id,
          c.customer_name,
          c.customer_phone,
          c.item_name,
          c.created_at,
          String(c.total_cents / div),
          String(c.deposit_cents / div),
          c.currency,
          `${c.outcome}${c.rejection_reason ? ` (${c.rejection_reason})` : ''}`,
        ]
      }),
    ]
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${(operator.brand_name || 'concierge').toLowerCase().replace(/\s+/g, '-')}-report.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) return <main className="p-8 text-sm opacity-70">…</main>

  return (
    <main data-niche={operator.niche} className="mx-auto max-w-6xl px-4 py-6 pb-16 sm:px-6">
      {/* Header */}
      <header className="luxury-card flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ring)]">
            <Sparkles size={13} />
            <span>{ta(lang, 'eyebrow')}</span>
          </p>
          <h1 className="font-serif-display mt-0.5 text-3xl font-semibold sm:text-4xl">
            {operator.brand_name || 'Operator Desk'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--muted)]/60 p-0.5">
            {(['en', 'ru', 'ar'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => switchAdminLang(l)}
                className={
                  'rounded-full px-2.5 py-1 text-[11px] font-bold uppercase transition ' +
                  (l === lang
                    ? 'btn-gold-luxury'
                    : 'opacity-70 hover:opacity-100')
                }
              >
                {l}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportAdminCsv}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)]/60 px-3.5 py-2 text-xs font-bold transition hover:border-[var(--ring)]"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          <Link
            href={liveBrandedUrl}
            className="btn-gold-luxury inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <span>{ta(lang, 'liveFront')}</span>
            <ExternalLink size={13} />
          </Link>
          {!isPublicVisitorSandbox && (
            <button
              type="button"
              onClick={signOut}
              className="rounded-full border border-[var(--border)] bg-[var(--muted)]/50 px-4 py-2 text-xs font-bold transition hover:border-[var(--ring)]"
            >
              {ta(lang, 'signOut')}
            </button>
          )}
        </div>
      </header>

      {sandboxMode && (
        <div className="mt-4 rounded-2xl border border-[var(--ring)]/40 bg-[var(--muted)] px-4 py-3 text-xs leading-relaxed">
          {ta(lang, 'sandboxBanner')}
        </div>
      )}

      {notice && (
        <div className="mt-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-500">
          ✅ {notice}
        </div>
      )}

      {/* 4 Executive AI Call-Center & Revenue KPI Cards */}
      <section className="mt-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="luxury-card p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
            {ta(lang, 'kpiTotalCalls')}
          </p>
          <p className="mt-1.5 text-3xl font-extrabold">
            <bdi dir="ltr">{callAnalytics.totalCalls}</bdi>
          </p>
          <p className="mt-1 text-[11px] opacity-65">
            {ta(lang, 'statAvailable')}: <bdi dir="ltr">{counts.availItems}/{counts.totalItems}</bdi>
          </p>
        </div>

        <div className="luxury-card border-emerald-500/25 p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            {ta(lang, 'kpiPurchased')}
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <p className="text-3xl font-extrabold text-emerald-700">
              <bdi dir="ltr">{callAnalytics.purchasedCount}</bdi>
            </p>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              <bdi dir="ltr">{callAnalytics.conversionRatePct}%</bdi>
            </span>
          </div>
          <p className="mt-1 text-[11px] opacity-65">
            {ta(lang, 'statLocked')}: <bdi dir="ltr">{counts.locked}</bdi>
          </p>
        </div>

        <div className="luxury-card border-rose-500/25 p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            {ta(lang, 'kpiRejected')}
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-rose-700">
            <bdi dir="ltr">{callAnalytics.rejectedCount}</bdi>
          </p>
          <p className="mt-1 truncate text-[11px] opacity-65">
            {ta(lang, 'callsFilterThinking')}: <bdi dir="ltr">{callAnalytics.thinkingCount}</bdi>
          </p>
        </div>

        <div className="luxury-card p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
            {ta(lang, 'kpiRevenueSaved')}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold sm:text-3xl">
            <bdi dir="ltr">
              {formatAdminMoney(callAnalytics.capturedRevenueCents, callAnalytics.currency)}
            </bdi>
          </p>
          <p className="mt-1 text-[11px] opacity-65">
            {ta(lang, 'deposit20')}:{' '}
            <bdi dir="ltr">
              {formatAdminMoney(callAnalytics.capturedDepositCents, callAnalytics.currency)}
            </bdi>
          </p>
        </div>
      </section>

      {/* Executive 6-Tab Navigation */}
      <nav className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ['analytics', `📊 ${ta(lang, 'tabAnalytics')}`],
            ['ai_billing', lang === 'ru' ? '💳 AI Баланс и База' : lang === 'ar' ? '💳 رصيد AI والقاعدة' : '💳 AI Balance & Rules'],
            ['calls', `🎙️ ${ta(lang, 'tabCalls')} (${voiceCalls.length})`],
            ['bookings', `${ta(lang, 'tabBookings')} (${bookings.length})`],
            ['fleet', `${ta(lang, 'tabFleet')} (${fleet.length})`],
            ...(!isPublicVisitorSandbox
              ? ([['trials', lang === 'ru' ? '🔗 Пробные ссылки (3м)' : lang === 'ar' ? '🔗 روابط التجربة (3د)' : '🔗 Trial Links (3m)']] as Array<[AdminTab, string]>)
              : []),
            ['settings', ta(lang, 'tabSettings')],
            ...(!isPublicVisitorSandbox
              ? ([['security', `🔐 ${ta(lang, 'tabSecurity')}`]] as Array<[AdminTab, string]>)
              : []),
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={
              'rounded-full px-4 py-2.5 text-xs font-extrabold transition sm:px-5 ' +
              (tab === id
                ? 'btn-gold-luxury'
                : 'border border-[var(--border)] bg-[var(--card)] opacity-80 hover:border-[var(--ring)] hover:opacity-100')
            }
          >
            {label}
          </button>
        ))}
      </nav>

      {/* TAB 1: EXECUTIVE ANALYTICS, FUNNEL & REJECTION REASONS CHARTS */}
      {tab === 'analytics' && (
        <AdminCallCenterView
          mode="analytics"
          lang={lang}
          calls={voiceCalls}
          analytics={callAnalytics}
          bookings={bookings}
          onOpenCallsTab={() => setTab('calls')}
        />
      )}

      {/* TAB 1B: AI VOICE BALANCE, 2-TIER ENGINE, CLEAN TOP-UP, VERIFIED UPSELLS & KNOWLEDGE BASE */}
      {tab === 'ai_billing' && (
        <AdminAiBillingView
          lang={lang}
          niche={operator.niche || 'yacht'}
          onNotify={(msg) => setNotice(msg)}
        />
      )}

      {/* TAB 2: RECORDED AI AUDIO CALLS, WAVEFORM PLAYER & TRANSCRIPTS */}
      {tab === 'calls' && (
        <AdminCallCenterView
          mode="calls"
          lang={lang}
          calls={voiceCalls}
          analytics={callAnalytics}
        />
      )}

      {/* TAB: SIGNED 3-MIN BROKER TRIAL LINKS & ACTIVITY TRACKER (MASTER ADMIN ONLY) */}
      {tab === 'trials' && !isPublicVisitorSandbox && (
        <AdminTrialsView lang={lang} onNotify={(msg) => setNotice(msg)} />
      )}

      {/* TAB 1: BOOKINGS & 1-CLICK SMS VERIFY */}
      {tab === 'bookings' && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  ['all', ta(lang, 'filterAll')],
                  ['awaiting', ta(lang, 'filterAwaiting')],
                  ['locked', ta(lang, 'filterLocked')],
                  ['released', ta(lang, 'filterReleased')],
                ] as Array<[typeof filter, string]>
              ).map(([fKey, label]) => (
                <button
                  key={fKey}
                  type="button"
                  onClick={() => setFilter(fKey)}
                  className={
                    'rounded-full border px-3 py-1.5 font-semibold ' +
                    (filter === fKey
                      ? 'border-[var(--ring)] bg-[var(--muted)] text-[var(--ring)]'
                      : 'border-[var(--border)] bg-[var(--card)] opacity-75')
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowManual((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ring)] px-4 py-2 text-xs font-bold text-[var(--ring)]"
            >
              <Plus size={14} />
              <span>{ta(lang, 'addManualBtn')}</span>
            </button>
          </div>

          {showManual && (
            <form onSubmit={addManualBooking} className="luxury-card grid gap-3 p-4 text-xs sm:grid-cols-3">
              <p className="font-bold sm:col-span-3">{ta(lang, 'manualTitle')}</p>
              <input
                required
                placeholder={ta(lang, 'clientName')}
                value={manualForm.customer_name}
                onChange={(e) => setManualForm({ ...manualForm, customer_name: e.target.value })}
              />
              <input
                required
                dir="ltr"
                placeholder={ta(lang, 'clientPhone')}
                value={manualForm.customer_phone}
                onChange={(e) => setManualForm({ ...manualForm, customer_phone: e.target.value })}
              />
              <select
                value={manualForm.item_id || fleet[0]?.id || ''}
                onChange={(e) => setManualForm({ ...manualForm, item_id: e.target.value })}
              >
                {fleet.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                dir="ltr"
                value={manualForm.start_date}
                onChange={(e) => setManualForm({ ...manualForm, start_date: e.target.value })}
              />
              <input
                type="time"
                dir="ltr"
                value={manualForm.start_time}
                onChange={(e) => setManualForm({ ...manualForm, start_time: e.target.value })}
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2 font-bold text-[var(--accent-foreground)]"
                >
                  {ta(lang, 'saveLock')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManual(false)}
                  className="rounded-full border border-[var(--border)] px-3 py-2"
                >
                  {ta(lang, 'cancel')}
                </button>
              </div>
            </form>
          )}

          {filteredBookings.length === 0 ? (
            <p className="py-8 text-center text-sm opacity-65">{ta(lang, 'noBookings')}</p>
          ) : (
            <div className="space-y-3">
              {filteredBookings.map((b) => {
                const digits = (b.customer_phone || '').replace(/\D/g, '')
                const ref = b.id.slice(0, 8).toUpperCase()
                const canVerify = ['pending', 'awaiting_verification'].includes(b.payment_status)
                const canRelease = !['cancelled', 'refunded'].includes(b.payment_status)
                const canRefund = ['deposit_paid', 'full_paid'].includes(b.payment_status)
                const statusKey = `status_${b.payment_status}` as keyof typeof import('@/lib/i18n-admin').ADMIN_UI.en
                const statusLabel = ta(lang, statusKey) || b.payment_status

                return (
                  <article
                    key={b.id}
                    className="luxury-card flex flex-wrap items-center justify-between gap-4 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{b.items?.name || 'Item'}</span>
                        <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[11px]">
                          <bdi dir="ltr">#{ref}</bdi>
                        </span>
                        <span
                          className={
                            'rounded-full px-2.5 py-0.5 text-[10px] font-bold ' +
                            (b.payment_status === 'deposit_paid' || b.payment_status === 'full_paid'
                              ? 'bg-emerald-500/15 text-emerald-700'
                              : b.payment_status === 'cancelled'
                              ? 'bg-rose-500/15 text-rose-700'
                              : 'bg-amber-500/15 text-amber-800')
                          }
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-sm opacity-85">
                        {b.customer_name} · <bdi dir="ltr">{b.customer_phone}</bdi>
                      </p>
                      <p className="text-xs opacity-70">
                        <bdi dir="ltr">
                          {b.start_date} · {b.start_time}
                        </bdi>
                        {b.extra_info ? ` · ${b.extra_info}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-end text-xs">
                        <p className="text-sm font-bold text-[var(--ring)]">
                          {ta(lang, 'deposit20')}:{' '}
                          <bdi dir="ltr">{formatAdminMoney(b.deposit_cents, b.currency)}</bdi>
                        </p>
                        <p className="opacity-70">
                          {ta(lang, 'total')}:{' '}
                          <bdi dir="ltr">{formatAdminMoney(b.total_cents, b.currency)}</bdi>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                        {digits && (
                          <a
                            href={`https://wa.me/${digits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full bg-[#25D366] px-3 py-2 text-[#052110]"
                          >
                            {ta(lang, 'waClient')}
                          </a>
                        )}
                        {canVerify && (
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, 'confirm')}
                            className="rounded-full bg-[var(--accent)] px-3.5 py-2 text-[var(--accent-foreground)]"
                          >
                            ✅ {ta(lang, 'verifyLock')}
                          </button>
                        )}
                        {canRelease && (
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, 'cancel')}
                            className="rounded-full border border-rose-500/40 px-3 py-2 text-rose-400"
                          >
                            {ta(lang, 'releaseSlot')}
                          </button>
                        )}
                        {canRefund && (
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, 'refund')}
                            className="rounded-full border border-amber-500/50 px-3 py-2 text-amber-500"
                          >
                            ↩️ {ta(lang, 'refundDeposit')}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: FLEET, PRICES & AVAILABILITY CRUD */}
      {tab === 'fleet' && (
        <section className="mt-6 space-y-6">
          <form onSubmit={saveFleetItem} className="luxury-card grid gap-3 p-5 text-xs md:grid-cols-3">
            <h2 className="font-serif-display text-2xl font-semibold md:col-span-3">
              {editingId ? ta(lang, 'editFleetTitle') : ta(lang, 'addFleetTitle')}
            </h2>

            <label>
              <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'itemName')}</span>
              <input
                required
                value={itemForm.name}
                onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                className="w-full"
                placeholder={
                  operator.niche === 'stays'
                    ? 'Palm Jumeirah 6BR Beachfront Villa'
                    : operator.niche === 'rental'
                    ? 'Lamborghini Huracán EVO Spyder'
                    : operator.niche === 'chauffeur'
                    ? 'Mercedes-Maybach S680'
                    : 'Majesty 85ft Superyacht'
                }
              />
            </label>

            <label>
              <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'baseRate')}</span>
              <input
                required
                inputMode="decimal"
                dir="ltr"
                value={itemForm.priceMajor}
                onChange={(e) => setItemForm({ ...itemForm, priceMajor: e.target.value })}
                className="w-full text-left"
                placeholder={
                  operator.niche === 'stays'
                    ? '4500'
                    : operator.niche === 'rental'
                    ? '3200'
                    : operator.niche === 'chauffeur'
                    ? '950'
                    : '1760'
                }
              />
            </label>

            <label>
              <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'currency')}</span>
              <select
                value={itemForm.currency}
                onChange={(e) => setItemForm({ ...itemForm, currency: e.target.value as any })}
                className="w-full"
              >
                <option value="AED">AED (UAE · 5%)</option>
                <option value="SAR">SAR (KSA · 15%)</option>
                <option value="QAR">QAR (Qatar · 0%)</option>
                <option value="OMR">OMR (Oman · 3-dec · 5%)</option>
              </select>
            </label>

            <label className="md:col-span-2">
              <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'specs')}</span>
              <input
                value={itemForm.specs}
                onChange={(e) => setItemForm({ ...itemForm, specs: e.target.value })}
                className="w-full"
                placeholder={
                  operator.niche === 'stays'
                    ? '6 bedrooms · private beach · infinity pool · butler'
                    : operator.niche === 'rental'
                    ? 'V10 640 HP · full insurance · 250 km/day · valet delivery'
                    : operator.niche === 'chauffeur'
                    ? '3 guests · flight tracking · VIP meet & greet · Wi-Fi'
                    : '85 ft · 4 cabins · jacuzzi · captain & crew'
                }
              />
            </label>

            <label>
              <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'photoUrl')}</span>
              <input
                dir="ltr"
                value={itemForm.photoUrl}
                onChange={(e) => setItemForm({ ...itemForm, photoUrl: e.target.value })}
                className="w-full text-left"
                placeholder={
                  operator.niche === 'stays'
                    ? '/images/stays-hero.webp'
                    : operator.niche === 'rental'
                    ? '/images/rental-lambo.webp'
                    : operator.niche === 'chauffeur'
                    ? '/images/car-maybach.webp'
                    : '/images/yacht-hero.webp'
                }
              />
            </label>

            <div className="flex gap-2 md:col-span-3">
              <button
                type="submit"
                className="rounded-full bg-[var(--accent)] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
              >
                {editingId ? ta(lang, 'saveChangesBtn') : ta(lang, 'addItemBtn')}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null)
                    setItemForm({ name: '', priceMajor: '', currency: 'AED', category: 'superyacht', specs: '', photoUrl: '/images/yacht-hero.webp' })
                  }}
                  className="rounded-full border border-[var(--border)] px-4 py-2.5 text-xs font-bold"
                >
                  {ta(lang, 'cancel')}
                </button>
              )}
            </div>
          </form>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fleet.map((item) => {
              const divisor = getCurrencyDivisor(item.currency)
              const specText = item.specs?.[lang] || item.specs?.en || ''
              return (
                <article key={item.id} className="luxury-card flex flex-col justify-between overflow-hidden">
                  <div>
                    <img
                      src={item.images?.hero || '/images/yacht-hero.webp'}
                      alt={item.name}
                      className="h-40 w-full object-cover"
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ' +
                            (item.status === 'available'
                              ? 'bg-emerald-500/15 text-emerald-700'
                              : 'bg-amber-500/15 text-amber-800')
                          }
                        >
                          {item.status === 'available'
                            ? ta(lang, 'statusAvailable')
                            : ta(lang, 'statusBooked')}
                        </span>
                        <span className="font-bold">
                          <bdi dir="ltr">{formatAdminMoney(item.base_price_cents, item.currency)}</bdi>
                        </span>
                      </div>
                      <h3 className="font-serif-display mt-2 text-xl font-semibold">{item.name}</h3>
                      <p className="mt-1 text-xs opacity-70">{specText}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-[var(--border)] p-3 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => toggleFleetStatus(item)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[var(--border)] py-2 hover:border-[var(--ring)]"
                    >
                      {item.status === 'available' ? <Lock size={12} /> : <Unlock size={12} />}
                      <span>
                        {item.status === 'available'
                          ? ta(lang, 'lockSlotBtn')
                          : ta(lang, 'unlockSlotBtn')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id)
                        setItemForm({
                          name: item.name,
                          priceMajor: String(item.base_price_cents / divisor),
                          currency: item.currency,
                          category: item.category,
                          specs: specText,
                          photoUrl: item.images?.hero || '/images/yacht-hero.webp',
                        })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2"
                    >
                      <Edit3 size={12} />
                      <span>{ta(lang, 'editBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFleetItem(item.id)}
                      className="inline-flex items-center rounded-full border border-rose-500/40 px-2.5 py-2 text-rose-400"
                      aria-label={ta(lang, 'deleteBtn')}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}

      {/* TAB 3: BRAND, MARKET & DIRECT PAYMENT SHIELD */}
      {tab === 'settings' && (
        <section className="mt-6 space-y-5">
          <form onSubmit={saveSettings} className="luxury-card p-6">
            <h2 className="font-serif-display text-2xl font-semibold">{ta(lang, 'settingsTitle')}</h2>
            <p className="mt-1 text-xs opacity-70">{ta(lang, 'settingsSub')}</p>

            <div className="mt-5 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'brandName')}</span>
                <input
                  value={operator.brand_name}
                  onChange={(e) => setOperator({ ...operator, brand_name: e.target.value })}
                  className="w-full"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'market')}</span>
                <select
                  value={operator.market}
                  onChange={(e) => setOperator({ ...operator, market: e.target.value as MarketId })}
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
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'niche')}</span>
                <select
                  value={operator.niche}
                  onChange={(e) => setOperator({ ...operator, niche: e.target.value as NicheId })}
                  className="w-full"
                >
                  <option value="yacht">Yachts (/yacht)</option>
                  <option value="chauffeur">Chauffeur VIP (/chauffeur)</option>
                  <option value="rental">Supercars (/rental)</option>
                  <option value="stays">Villas & Stays (/stays)</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'whatsapp')}</span>
                <input
                  dir="ltr"
                  value={operator.whatsapp}
                  onChange={(e) => setOperator({ ...operator, whatsapp: e.target.value })}
                  placeholder="+971 50 000 0000"
                  className="w-full text-left"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'telegramId')}</span>
                <input
                  dir="ltr"
                  value={operator.telegram_chat_id}
                  onChange={(e) => setOperator({ ...operator, telegram_chat_id: e.target.value })}
                  placeholder="e.g. 123456789"
                  className="w-full text-left"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'paymentMode')}</span>
                <select
                  value={operator.payment_mode}
                  onChange={(e) =>
                    setOperator({ ...operator, payment_mode: e.target.value as OperatorPaymentMode })
                  }
                  className="w-full"
                >
                  <option value="payment_link">{ta(lang, 'modeLink')}</option>
                  <option value="ziina">{ta(lang, 'modeZiina')}</option>
                  <option value="stripe">{ta(lang, 'modeStripe')}</option>
                  <option value="sandbox">{ta(lang, 'modeSandbox')}</option>
                </select>
              </label>

              <label className="sm:col-span-2">
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'paymentLink')}</span>
                <input
                  dir="ltr"
                  value={operator.payment_link_url}
                  onChange={(e) => setOperator({ ...operator, payment_link_url: e.target.value })}
                  placeholder="https://pay.ziina.com/yourbrand"
                  className="w-full text-left"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'usdtWallet')}</span>
                <input
                  dir="ltr"
                  value={operator.usdt_trc20_wallet}
                  onChange={(e) => setOperator({ ...operator, usdt_trc20_wallet: e.target.value })}
                  placeholder="T... (TRC20 TRON)"
                  className="w-full text-left"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">USDT BEP20 Wallet (BNB Chain)</span>
                <input
                  dir="ltr"
                  value={operator.usdt_bep20_wallet}
                  onChange={(e) => setOperator({ ...operator, usdt_bep20_wallet: e.target.value })}
                  placeholder="0x... (BEP20 / BSC)"
                  className="w-full text-left"
                />
              </label>

              <label>
                <span className="mb-1 block font-bold uppercase opacity-70">{ta(lang, 'tgBotUsername')}</span>
                <input
                  dir="ltr"
                  value={operator.telegram_bot_username || ''}
                  onChange={(e) => setOperator({ ...operator, telegram_bot_username: e.target.value })}
                  placeholder="@YourConciergeBot"
                  className="w-full text-left"
                />
              </label>
            </div>

            {/* Telegram Diagnostic Test Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--muted)]/60 p-4 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-bold">Telegram Bot Diagnostics</p>
                <p className="mt-0.5 opacity-75">
                  Requires <code>TELEGRAM_BOT_TOKEN</code> in environment settings + pressing <code>/start</code> on your bot first.
                </p>
                {tgTestStatus && (
                  <p className={`mt-1.5 font-semibold ${tgTestStatus.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {tgTestStatus.ok ? '✅ ' : '❌ '}
                    {tgTestStatus.text}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={tgTesting}
                onClick={testTelegramConnection}
                className="shrink-0 rounded-full border border-[var(--ring)] px-4 py-2 font-bold text-[var(--ring)] disabled:opacity-50"
              >
                {tgTesting ? 'Testing…' : '📨 Send Test Telegram Message'}
              </button>
            </div>

            {/* Live Status of All Omnichannel AI, Telephony & Payment Systems */}
            <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ring)]">
                {ta(lang, 'apiHubTitle')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed opacity-70">{ta(lang, 'gatewaysSub')}</p>
              <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { name: 'Gemini 3 Chat & Knowledge AI', ok: apiReadiness.geminiLive },
                  { name: 'Vapi WebRTC + ElevenLabs Flash v2.5 Voice AI', ok: apiReadiness.vapiVoice },
                  { name: 'Telegram 1-Click SMS Shield Bot', ok: gatewayStatus.telegramBot },
                  { name: 'USDT (TRC20 / BEP20)', ok: Boolean(operator.usdt_trc20_wallet || operator.usdt_bep20_wallet || gatewayStatus.usdtEnv) },
                  { name: 'Operator Link (Ziina / Tap / Moyasar)', ok: Boolean(operator.payment_link_url) },
                  { name: 'Twilio Outbound SIM Phone Line', ok: apiReadiness.twilioTelephony },
                  { name: 'WhatsApp Business Cloud API', ok: apiReadiness.whatsappCloud },
                  { name: 'NOWPayments Auto-USDT Webhook', ok: apiReadiness.nowPaymentsCrypto },
                  { name: 'Stripe / Ziina Card API', ok: gatewayStatus.stripe || gatewayStatus.ziina },
                ].map((gw) => (
                  <div
                    key={gw.name}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5"
                  >
                    <span className="min-w-0 break-words font-semibold">{gw.name}</span>
                    <span
                      className={
                        'shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold ' +
                        (gw.ok
                          ? 'bg-emerald-500/15 text-emerald-700'
                          : 'bg-amber-500/15 text-amber-800')
                      }
                    >
                      {gw.ok ? ta(lang, 'connected') : ta(lang, 'readyToConnect')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4">
              <div className="min-w-0">
                <p className="text-sm font-bold">{ta(lang, 'connectStripe')}</p>
                <p className="text-[11px] opacity-65">{ta(lang, 'connectStripeSub')}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (sandboxMode) {
                    flashNotice(ta(lang, 'savedOk'))
                    return
                  }
                  const res = await fetch('/api/admin/stripe/connect', { method: 'POST' })
                  const json = await res.json().catch(() => null)
                  if (res.ok && json?.data?.url) {
                    window.open(json.data.url, '_blank', 'noopener,noreferrer')
                  } else {
                    flashNotice(json?.error || 'Stripe Connect failed')
                  }
                }}
                className="rounded-full border border-[var(--ring)] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ring)] transition hover:opacity-90"
              >
                {ta(lang, 'connectStripe')}
              </button>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                className="rounded-full bg-[var(--accent)] px-6 py-3 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)]"
              >
                {ta(lang, 'saveSettings')}
              </button>
            </div>
          </form>

          {/* Operator's Branded Live Link Box */}
          <div className="luxury-card p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[var(--ring)]">{ta(lang, 'yourLiveLink')}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(liveBrandedUrl)
                  setCopiedLink(true)
                  setTimeout(() => setCopiedLink(false), 1800)
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-1.5 font-bold text-[var(--accent-foreground)]"
              >
                {copiedLink ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedLink ? ta(lang, 'copied') : ta(lang, 'copyLink')}</span>
              </button>
            </div>
            <p className="mt-2 break-all font-mono text-[11px] opacity-80" dir="ltr">
              {liveBrandedUrl}
            </p>
          </div>

          {/* 1-Line Universal Website Widget Embed Code (WordPress / Wix / Shopify / Tilda / Custom Sites) */}
          {(() => {
            const origin =
              typeof window !== 'undefined' ? window.location.origin : 'https://arabianconcierge.com'
            const cleanWa = operator.whatsapp.replace(/\D/g, '')
            const cleanBrand = (operator.brand_name || 'VIP CONCIERGE').replace(/"/g, '&quot;')
            const embedSnippet = `<script src="${origin}/widget.js" data-niche="${operator.niche}" data-market="${operator.market}" data-brand="${cleanBrand}"${cleanWa ? ` data-wa="${cleanWa}"` : ''} data-lang="${lang}"${operator.payment_link_url ? ` data-paylink="${operator.payment_link_url.replace(/"/g, '&quot;')}"` : ''}${operator.usdt_trc20_wallet ? ` data-usdt="${operator.usdt_trc20_wallet.replace(/"/g, '&quot;')}"` : ''} defer></script>`

            return (
              <div className="luxury-card space-y-2.5 p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[var(--ring)]">
                      {lang === 'ru'
                        ? '🔌 1-строчный код виджета для готового сайта (WordPress / Tilda / Wix / HTML)'
                        : lang === 'ar'
                        ? '🔌 كود التضمين من سطر واحد لأي موقع جاهز (WordPress / Wix / Shopify)'
                        : '🔌 1-Line Embed Widget for Existing Websites (WordPress / Wix / Shopify / Tilda / HTML)'}
                    </span>
                    <p className="mt-0.5 text-[11px] opacity-70">
                      {lang === 'ru'
                        ? 'Добавьте перед </body>, чтобы подключить бронь слотов, оплаты, AI-чат и голосовой AI к любому дизайну.'
                        : lang === 'ar'
                        ? 'أضف هذا السطر قبل </body> لتفعيل الحجز والدفع والمساعد الذكي الصوتي على أي موقع.'
                        : 'Paste before </body> on any existing client website to attach booking, deposit lock, AI chat, and Voice AI.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(embedSnippet)
                      setCopiedEmbed(true)
                      setTimeout(() => setCopiedEmbed(false), 1800)
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-1.5 font-bold text-[var(--accent-foreground)]"
                  >
                    {copiedEmbed ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedEmbed ? ta(lang, 'copied') : ta(lang, 'copyLink')}</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-[var(--border)] bg-[var(--muted)]/60 p-3 font-mono text-[11px] opacity-85"
                >
                  {embedSnippet}
                </pre>
              </div>
            )
          })()}
        </section>
      )}

      {/* TAB 4: SECURITY & CHANGE ADMIN PASSWORD (WITH EYE TOGGLES) */}
      {tab === 'security' && (
        <section className="mt-6 max-w-xl">
          <form onSubmit={handleChangePassword} className="luxury-card space-y-4 p-6">
            <div className="flex items-center gap-2 text-[var(--ring)]">
              <ShieldCheck size={20} />
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--foreground)]">
                {ta(lang, 'securityTitle')}
              </h2>
            </div>
            <p className="text-xs leading-relaxed opacity-75">{ta(lang, 'securitySub')}</p>

            {(
              [
                ['current', ta(lang, 'currentPassword'), 'current-password'],
                ['next', ta(lang, 'newPassword'), 'new-password'],
                ['confirm', ta(lang, 'confirmPassword'), 'new-password'],
              ] as Array<['current' | 'next' | 'confirm', string, string]>
            ).map(([field, label, autoComplete]) => (
              <label key={field} className="block text-xs">
                <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">
                  {label}
                </span>
                <div className="relative">
                  <input
                    required
                    type={showPw[field] ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete={autoComplete}
                    value={pwForm[field]}
                    onChange={(e) => setPwForm({ ...pwForm, [field]: e.target.value })}
                    className="w-full pe-11 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((prev) => ({ ...prev, [field]: !prev[field] }))}
                    aria-label={showPw[field] ? ta(lang, 'hidePassword') : ta(lang, 'showPassword')}
                    className="absolute inset-y-0 end-2 flex items-center justify-center px-2 opacity-70 hover:opacity-100"
                  >
                    {showPw[field] ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            ))}

            {pwError && (
              <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-500">
                {pwError}
              </p>
            )}

            {pwSuccess && (
              <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-500">
                ✅ {pwSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={pwSaving}
              className="w-full rounded-full bg-[var(--accent)] py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-foreground)] disabled:opacity-50"
            >
              {ta(lang, 'changePasswordBtn')}
            </button>
          </form>
        </section>
      )}
    </main>
  )
}
