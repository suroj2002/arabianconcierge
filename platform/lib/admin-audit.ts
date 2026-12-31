// ============================================================
// Admin Activity Audit Log (Secret-Redacted)
// Stored in private Vercel Blob (state/admin_audit_v1.json)
// ============================================================
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export const ADMIN_AUDIT_BLOB_PATH = 'state/admin_audit_v1.json'

export interface AdminAuditEntry {
  id: string
  action: string
  detail: string
  ip?: string
  at: string
}

let memoryAudit: AdminAuditEntry[] = []

function redactSecrets(text: string): string {
  return String(text || '')
    .replace(/sk_(test|live)_[A-Za-z0-9]+/g, 'sk_$1_[REDACTED]')
    .replace(/whsec_[A-Za-z0-9]+/g, 'whsec_[REDACTED]')
    .replace(/\d{8,12}:[A-Za-z0-9_-]{20,}/g, '[TG_TOKEN_REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 260)
}

export async function getAdminAuditLog(): Promise<AdminAuditEntry[]> {
  if (isBlobConfigured()) {
    const stored = await readBlobJson<AdminAuditEntry[]>(ADMIN_AUDIT_BLOB_PATH)
    if (Array.isArray(stored)) {
      memoryAudit = stored
      return stored
    }
  }
  return memoryAudit
}

export async function appendAdminAudit(params: {
  action: string
  detail: string
  ip?: string
}): Promise<void> {
  try {
    const existing = await getAdminAuditLog()
    const entry: AdminAuditEntry = {
      id: `aud_${Date.now().toString(36)}`,
      action: redactSecrets(params.action),
      detail: redactSecrets(params.detail),
      ip: params.ip ? params.ip.slice(0, 18) : undefined,
      at: new Date().toISOString(),
    }
    const next = [entry, ...existing].slice(0, 200)
    memoryAudit = next
    if (isBlobConfigured()) {
      await writeBlobJson(ADMIN_AUDIT_BLOB_PATH, next)
    }
  } catch {}
}
