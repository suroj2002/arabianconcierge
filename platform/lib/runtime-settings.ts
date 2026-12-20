// ============================================================
// Runtime Operator Settings Store (Wallets, Payment Link, Telegram)
// Reads/writes in priority order:
//   1. Upstash Redis (global persistence across all devices/instances)
//   2. Private Vercel Blob (global persistence across all devices/instances)
//   3. Signed cookie + server memory fallback (works immediately without DB/Redis)
//   4. Environment variables (default fallback)
// ============================================================
import crypto from 'crypto'
import { cookies } from 'next/headers'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import type { MarketId, NicheId, OperatorPaymentMode } from '@/lib/types/database'

const SETTINGS_COOKIE = 'ac_runtime_settings'
const REDIS_SETTINGS_KEY = 'arabianconcierge:runtime_settings_v1'
const BLOB_SETTINGS_PATH = 'state/runtime_settings_v1.json'

export interface RuntimeSettings {
  brand_name: string
  market: MarketId
  niche: NicheId
  whatsapp: string
  telegram_chat_id: string
  telegram_bot_username: string
  payment_mode: OperatorPaymentMode
  payment_link_url: string
  usdt_trc20_wallet: string
  usdt_bep20_wallet: string
  updated_at?: string
}

let memorySettings: RuntimeSettings | null = null

function getSecret(): string {
  return (
    process.env.ADMIN_AUTH_SECRET ||
    process.env.TELEGRAM_VERIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'arabian-concierge-settings-secret-v1'
  )
}

function encodeSigned(obj: RuntimeSettings): string {
  const b64 = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', getSecret()).update(b64).digest('hex')
  return `${b64}.${sig}`
}

function decodeSigned(token: string | undefined): RuntimeSettings | null {
  if (!token || !token.includes('.')) return null
  const [b64, sig] = token.split('.')
  if (!b64 || !sig) return null
  const expected = crypto.createHmac('sha256', getSecret()).update(b64).digest('hex')
  if (expected.length !== sig.length) return null
  try {
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as RuntimeSettings
  } catch {
    return null
  }
}

function isUpstashConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL || ''
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || ''
  return Boolean(url && token && !url.includes('your-db') && !token.endsWith('...'))
}

export function getDefaultRuntimeSettings(): RuntimeSettings {
  return {
    brand_name: 'AZURE SUPERYACHTS',
    market: 'dubai',
    niche: 'yacht',
    whatsapp: '+971500000000',
    telegram_chat_id: process.env.TELEGRAM_CHAT_ID || '',
    telegram_bot_username: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || '',
    payment_mode: 'payment_link',
    payment_link_url: '',
    usdt_trc20_wallet: process.env.NEXT_PUBLIC_USDT_WALLET || '',
    usdt_bep20_wallet: process.env.NEXT_PUBLIC_USDT_BEP20_WALLET || '',
  }
}

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const defaults = getDefaultRuntimeSettings()

  if (isUpstashConfigured()) {
    try {
      const res = await fetch(
        `${process.env.UPSTASH_REDIS_REST_URL}/get/${encodeURIComponent(REDIS_SETTINGS_KEY)}`,
        {
          headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` },
          cache: 'no-store',
        }
      )
      if (res.ok) {
        const data = await res.json()
        if (data?.result) {
          const parsed = JSON.parse(data.result) as Partial<RuntimeSettings>
          memorySettings = { ...defaults, ...parsed }
          return memorySettings
        }
      }
    } catch {
      // Fall through
    }
  }

  if (isBlobConfigured()) {
    const fromBlob = await readBlobJson<Partial<RuntimeSettings>>(BLOB_SETTINGS_PATH)
    if (fromBlob) {
      memorySettings = { ...defaults, ...fromBlob }
      return memorySettings
    }
  }

  try {
    const cookieVal = cookies().get(SETTINGS_COOKIE)?.value
    const fromCookie = decodeSigned(cookieVal)
    if (fromCookie) {
      memorySettings = { ...defaults, ...fromCookie }
      return memorySettings
    }
  } catch {
    // Non-request context
  }

  if (memorySettings) {
    return { ...defaults, ...memorySettings }
  }

  return defaults
}

export async function saveRuntimeSettings(
  patch: Partial<RuntimeSettings>
): Promise<{ settings: RuntimeSettings; persistedGlobally: boolean }> {
  const current = await getRuntimeSettings()
  const merged: RuntimeSettings = {
    ...current,
    brand_name: typeof patch.brand_name === 'string' ? patch.brand_name.trim() : current.brand_name,
    market: (patch.market as MarketId) || current.market,
    niche: (patch.niche as NicheId) || current.niche,
    whatsapp: typeof patch.whatsapp === 'string' ? patch.whatsapp.trim() : current.whatsapp,
    telegram_chat_id:
      typeof patch.telegram_chat_id === 'string'
        ? patch.telegram_chat_id.trim()
        : current.telegram_chat_id,
    telegram_bot_username:
      typeof patch.telegram_bot_username === 'string'
        ? patch.telegram_bot_username.trim().replace(/^@/, '')
        : current.telegram_bot_username,
    payment_mode: (patch.payment_mode as OperatorPaymentMode) || current.payment_mode,
    payment_link_url:
      typeof patch.payment_link_url === 'string'
        ? patch.payment_link_url.trim()
        : current.payment_link_url,
    usdt_trc20_wallet:
      typeof patch.usdt_trc20_wallet === 'string'
        ? patch.usdt_trc20_wallet.trim()
        : current.usdt_trc20_wallet,
    usdt_bep20_wallet:
      typeof patch.usdt_bep20_wallet === 'string'
        ? patch.usdt_bep20_wallet.trim()
        : current.usdt_bep20_wallet,
    updated_at: new Date().toISOString(),
  }

  memorySettings = merged
  let persistedGlobally = false

  if (isUpstashConfigured()) {
    try {
      const res = await fetch(
        `${process.env.UPSTASH_REDIS_REST_URL}/set/${encodeURIComponent(REDIS_SETTINGS_KEY)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(JSON.stringify(merged)),
        }
      )
      persistedGlobally = res.ok
    } catch {
      persistedGlobally = false
    }
  }

  if (isBlobConfigured()) {
    const savedToBlob = await writeBlobJson(BLOB_SETTINGS_PATH, merged)
    if (savedToBlob) persistedGlobally = true
  }

  try {
    cookies().set(SETTINGS_COOKIE, encodeSigned(merged), {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
  } catch {
    // ignore outside mutable response
  }

  return { settings: merged, persistedGlobally }
}
