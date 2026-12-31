// ============================================================
// Optional RFC-6238 TOTP 2FA & Recovery Codes for Master Admin
// Disabled by default until explicitly enrolled by the administrator,
// ensuring existing admin access is never locked out.
// ============================================================
import crypto from 'crypto'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export const ADMIN_TOTP_BLOB_PATH = 'state/admin_totp_v1.json'

interface TotpRecord {
  enabled: boolean
  secret_base32: string
  recovery_hashes: string[]
  updated_at: string
}

let memoryTotp: TotpRecord | null = null

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function toBase32(buf: Buffer): string {
  let bits = 0
  let value = 0
  let out = ''
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i]
    bits += 8
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return out
}

function fromBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function generateTotpCode(secretBase32: string, stepOffset = 0): string {
  const key = fromBase32(secretBase32)
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset
  const msg = Buffer.alloc(8)
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  msg.writeUInt32BE(counter >>> 0, 4)
  const hmac = crypto.createHmac('sha1', key).update(msg).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(code % 1000000).padStart(6, '0')
}

export async function getTotpRecord(): Promise<TotpRecord | null> {
  if (isBlobConfigured()) {
    const stored = await readBlobJson<TotpRecord>(ADMIN_TOTP_BLOB_PATH)
    if (stored) {
      memoryTotp = stored
      return stored
    }
  }
  return memoryTotp
}

async function saveTotpRecord(rec: TotpRecord): Promise<void> {
  memoryTotp = rec
  if (isBlobConfigured()) {
    await writeBlobJson(ADMIN_TOTP_BLOB_PATH, rec)
  }
}

export async function startTotpEnrollment(): Promise<{
  secretBase32: string
  otpauthUri: string
  recoveryCodes: string[]
}> {
  const secretBase32 = toBase32(crypto.randomBytes(20))
  const recoveryCodes = Array.from({ length: 6 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  )
  const recovery_hashes = recoveryCodes.map((c) =>
    crypto.createHash('sha256').update(c).digest('hex')
  )

  await saveTotpRecord({
    enabled: false,
    secret_base32: secretBase32,
    recovery_hashes,
    updated_at: new Date().toISOString(),
  })

  return {
    secretBase32,
    otpauthUri: `otpauth://totp/ArabianConcierge:Admin?secret=${secretBase32}&issuer=ArabianConcierge`,
    recoveryCodes,
  }
}

export async function confirmTotpEnrollment(code: string): Promise<boolean> {
  const rec = await getTotpRecord()
  if (!rec) return false
  const clean = code.replace(/\s+/g, '')
  const valid = [-1, 0, 1].some((off) => generateTotpCode(rec.secret_base32, off) === clean)
  if (!valid) return false
  await saveTotpRecord({ ...rec, enabled: true, updated_at: new Date().toISOString() })
  return true
}

export async function verifyTotpOrRecovery(code: string): Promise<boolean> {
  const rec = await getTotpRecord()
  if (!rec || !rec.enabled) return true
  const clean = code.trim().toUpperCase().replace(/\s+/g, '')
  if (!clean) return false

  if (/^\d{6}$/.test(clean)) {
    return [-1, 0, 1].some((off) => generateTotpCode(rec.secret_base32, off) === clean)
  }

  const hash = crypto.createHash('sha256').update(clean).digest('hex')
  const idx = rec.recovery_hashes.indexOf(hash)
  if (idx >= 0) {
    const nextHashes = rec.recovery_hashes.filter((_, i) => i !== idx)
    await saveTotpRecord({ ...rec, recovery_hashes: nextHashes, updated_at: new Date().toISOString() })
    return true
  }
  return false
}

export async function disableTotp(): Promise<void> {
  await saveTotpRecord({
    enabled: false,
    secret_base32: '',
    recovery_hashes: [],
    updated_at: new Date().toISOString(),
  })
}
