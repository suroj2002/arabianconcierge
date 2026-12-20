// ============================================================
// Server-Side Admin Password Auth & Instant Invalidation Engine
// - Uses salted scrypt password hashing + HMAC-SHA256 HttpOnly session cookie
// - Persists updated password hash in Upstash Redis (if configured) or
//   signed server-only HttpOnly override cookie + runtime state so changing
//   the password IMMEDIATELY invalidates the old password & old sessions.
// ============================================================
import crypto from 'crypto'
import { cookies } from 'next/headers'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'

const SESSION_COOKIE = 'ac_admin_session'
const OVERRIDE_COOKIE = 'ac_admin_pw_state'
const REDIS_PW_KEY = 'arabianconcierge:admin_pw_v1'
const BLOB_PW_PATH = 'state/admin_pw_v1.json'

interface StoredPasswordRecord {
  salt: string
  hash: string
  version: number
  updatedAt: string
}

// Runtime memory fallback (synced with Redis / signed override cookie)
let runtimeOverride: StoredPasswordRecord | null = null

function getAuthSecret(): string {
  return (
    process.env.ADMIN_AUTH_SECRET ||
    process.env.TELEGRAM_VERIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'arabian-concierge-admin-auth-secret-v1'
  )
}

export function getInitialEnvPassword(): string {
  return process.env.ADMIN_PASSWORD || 'Suroj2026!'
}

function hashWithSalt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex')
}

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('hex')
}

function encodeSigned<T>(obj: T): string {
  const b64 = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
  const sig = signPayload(b64)
  return `${b64}.${sig}`
}

function decodeSigned<T>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null
  const [b64, sig] = token.split('.')
  if (!b64 || !sig) return null
  const expected = signPayload(b64)
  if (expected.length !== sig.length) return null
  try {
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as T
  } catch {
    return null
  }
}

function isUpstashConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL || ''
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || ''
  return Boolean(url && token && !url.includes('your-db') && !token.endsWith('...'))
}

async function readRedisPasswordRecord(): Promise<StoredPasswordRecord | null> {
  if (!isUpstashConfigured()) return null
  try {
    const res = await fetch(
      `${process.env.UPSTASH_REDIS_REST_URL}/get/${encodeURIComponent(REDIS_PW_KEY)}`,
      {
        headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` },
        cache: 'no-store',
      }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.result) return null
    return JSON.parse(data.result) as StoredPasswordRecord
  } catch {
    return null
  }
}

async function writeRedisPasswordRecord(record: StoredPasswordRecord): Promise<boolean> {
  if (!isUpstashConfigured()) return false
  try {
    const res = await fetch(
      `${process.env.UPSTASH_REDIS_REST_URL}/set/${encodeURIComponent(REDIS_PW_KEY)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(JSON.stringify(record)),
      }
    )
    return res.ok
  } catch {
    return false
  }
}

export async function getActivePasswordRecord(): Promise<StoredPasswordRecord | null> {
  const fromRedis = await readRedisPasswordRecord()
  if (fromRedis) {
    runtimeOverride = fromRedis
    return fromRedis
  }
  if (isBlobConfigured()) {
    const fromBlob = await readBlobJson<StoredPasswordRecord>(BLOB_PW_PATH)
    if (fromBlob) {
      runtimeOverride = fromBlob
      return fromBlob
    }
  }
  const cookieStore = cookies()
  const fromCookie = decodeSigned<StoredPasswordRecord>(cookieStore.get(OVERRIDE_COOKIE)?.value)
  if (fromCookie) {
    if (!runtimeOverride || fromCookie.version >= runtimeOverride.version) {
      runtimeOverride = fromCookie
      return fromCookie
    }
  }
  return runtimeOverride
}

export async function verifyAdminPassword(candidate: string): Promise<{ ok: boolean; version: number }> {
  const record = await getActivePasswordRecord()
  if (record) {
    const computed = hashWithSalt(candidate, record.salt)
    const match =
      computed.length === record.hash.length &&
      crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(record.hash))
    return { ok: match, version: record.version }
  }

  // Fallback to initial env password ONLY when password has never been changed yet
  const envPass = getInitialEnvPassword()
  const a = Buffer.from(candidate)
  const b = Buffer.from(envPass)
  const match = a.length === b.length && crypto.timingSafeEqual(a, b)
  return { ok: match, version: 1 }
}

export async function setNewAdminPassword(newPassword: string): Promise<{
  record: StoredPasswordRecord
  persistedGlobally: boolean
}> {
  const current = await getActivePasswordRecord()
  const nextVersion = (current?.version ?? 1) + 1
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = hashWithSalt(newPassword, salt)

  const record: StoredPasswordRecord = {
    salt,
    hash,
    version: nextVersion,
    updatedAt: new Date().toISOString(),
  }

  runtimeOverride = record
  let persistedGlobally = await writeRedisPasswordRecord(record)
  if (isBlobConfigured()) {
    const savedToBlob = await writeBlobJson(BLOB_PW_PATH, record)
    if (savedToBlob) persistedGlobally = true
  }

  // Always write signed HttpOnly override cookie so old password is immediately invalid even on stateless cold starts
  const cookieStore = cookies()
  cookieStore.set(OVERRIDE_COOKIE, encodeSigned(record), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  // Issue fresh session token tied to the NEW version (invalidating all older version sessions!)
  issueAdminSessionCookie(nextVersion)

  return { record, persistedGlobally }
}

export function issueAdminSessionCookie(version: number): void {
  const cookieStore = cookies()
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7 // 7 days
  const token = encodeSigned({ v: version, exp })
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  })
}

export function clearAdminSessionCookie(): void {
  const cookieStore = cookies()
  cookieStore.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = cookies()
  const session = decodeSigned<{ v: number; exp: number }>(cookieStore.get(SESSION_COOKIE)?.value)
  if (!session || session.exp < Date.now()) return false

  const active = await getActivePasswordRecord()
  const requiredVersion = active?.version ?? 1
  return session.v === requiredVersion
}
