// ============================================================
// Rate Limiter (Upstash Redis REST API with fixed EXPIRE TTL + Memory fallback)
// ============================================================

const memoryStore = new Map<string, { count: number; resetAt: number }>()

export async function ratelimitLimit(
  key: string,
  limit: number = 25,
  windowMs: number = 10 * 60 * 1000
): Promise<{ success: boolean; remaining: number; resetAt: number }> {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    return upstashLimit(key, limit, windowMs)
  }
  return memoryLimit(key, limit, windowMs)
}

async function upstashLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ success: boolean; remaining: number; resetAt: number }> {
  try {
    const baseUrl = process.env.UPSTASH_REDIS_REST_URL!.replace(/\/+$/, '')
    const token = process.env.UPSTASH_REDIS_REST_TOKEN!
    const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000))

    // Use Upstash pipeline so INCR + EXPIRE (only on new/no-TTL keys) run atomically
    const response = await fetch(`${baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, ttlSeconds, 'NX'],
      ]),
    })

    if (!response.ok) return memoryLimit(key, limit, windowMs)

    const results = await response.json()
    const count = Number(results?.[0]?.result ?? 1)
    if (count === 1) {
      // Fallback in case Redis < 7 doesn't support EXPIRE NX
      await fetch(`${baseUrl}/expire/${encodeURIComponent(key)}/${ttlSeconds}`, {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null)
    }

    return {
      success: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + windowMs,
    }
  } catch {
    return memoryLimit(key, limit, windowMs)
  }
}

function memoryLimit(
  key: string,
  limit: number,
  windowMs: number
): { success: boolean; remaining: number; resetAt: number } {
  const now = Date.now()
  const entry = memoryStore.get(key)

  if (!entry || now > entry.resetAt) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs })
    return { success: true, remaining: limit - 1, resetAt: now + windowMs }
  }

  entry.count += 1
  memoryStore.set(key, entry)

  return {
    success: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    resetAt: entry.resetAt,
  }
}

export const ratelimit = {
  limit: ratelimitLimit,
}
