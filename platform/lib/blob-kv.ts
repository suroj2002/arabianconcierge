// ============================================================
// Private Vercel Blob JSON Key-Value Helper
// - Build-time safe: never accesses BLOB_READ_WRITE_TOKEN at import time
// - Uses private access + useCache: false for immediate cross-device consistency
//   across desktop, mobile, and serverless instances
// ============================================================
import { get, put } from '@vercel/blob'

export function isBlobConfigured(): boolean {
  const token = process.env.BLOB_READ_WRITE_TOKEN || ''
  return Boolean(token && token.length > 10)
}

export async function readBlobJson<T>(pathname: string): Promise<T | null> {
  if (!isBlobConfigured()) return null
  try {
    const result = await get(pathname, {
      access: 'private',
      useCache: false,
    })
    if (!result || result.statusCode !== 200 || !result.stream) return null
    const text = await new Response(result.stream).text()
    if (!text) return null
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

export async function writeBlobJson(pathname: string, value: unknown): Promise<boolean> {
  if (!isBlobConfigured()) return false
  try {
    await put(pathname, JSON.stringify(value), {
      access: 'private',
      allowOverwrite: true,
      contentType: 'application/json',
    })
    return true
  } catch (err) {
    console.error(`Blob write failed for ${pathname}:`, err)
    return false
  }
}
