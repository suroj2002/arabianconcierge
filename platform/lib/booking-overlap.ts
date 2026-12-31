// ============================================================
// Deterministic Booking Time-Range, Timezone & Buffer Engine
// Prevents overlapping bookings (including overnight & multi-day),
// enforces preparation/cleaning buffers, and separates physical
// resource identity from visual labels.
// ============================================================
import type { MarketId } from '@/lib/types/database'

export const MARKET_TIMEZONES: Record<MarketId, { iana: string; offsetHours: number }> = {
  dubai: { iana: 'Asia/Dubai', offsetHours: 4 },
  riyadh: { iana: 'Asia/Riyadh', offsetHours: 3 },
  jeddah: { iana: 'Asia/Riyadh', offsetHours: 3 },
  doha: { iana: 'Asia/Qatar', offsetHours: 3 },
  muscat: { iana: 'Asia/Muscat', offsetHours: 4 },
}

export type BookingMode = 'instant_booking' | 'request_to_book'

export function resolveBookingDurationMinutes(durationValue?: string | null): number {
  const v = (durationValue || '').trim().toLowerCase()
  if (/^\d+h$/.test(v)) return Math.max(60, parseInt(v, 10) * 60)
  if (/^\d+d$/.test(v)) return Math.max(1440, parseInt(v, 10) * 1440)
  if (/^\d+n$/.test(v)) return Math.max(1440, parseInt(v, 10) * 1440)
  if (v === 'transfer') return 120
  if (v === 'intercity') return 360
  return 120
}

export function computeBookingWindowMs(params: {
  startDate: string
  startTime?: string | null
  endDate?: string | null
  durationValue?: string | null
  market?: MarketId
}): { startMs: number; endMs: number } {
  const tzOffsetMs =
    (MARKET_TIMEZONES[params.market || 'dubai']?.offsetHours ?? 4) * 3600 * 1000
  const [y, m, d] = params.startDate.split('-').map((n) => parseInt(n, 10))
  const [hh, mm] = (params.startTime || '00:00').split(':').map((n) => parseInt(n, 10))

  const startUtcWall = Date.UTC(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0)
  const startMs = startUtcWall - tzOffsetMs

  const durationMin = resolveBookingDurationMinutes(params.durationValue)
  let endMs = startMs + durationMin * 60 * 1000

  if (params.endDate && params.endDate > params.startDate) {
    const [ey, em, ed] = params.endDate.split('-').map((n) => parseInt(n, 10))
    const endDateWall = Date.UTC(ey || 2026, (em || 1) - 1, ed || 1, hh || 0, mm || 0, 0, 0) - tzOffsetMs
    if (endDateWall > endMs) endMs = endDateWall
  }

  return { startMs, endMs }
}

/**
 * Checks if two half-open intervals (aStart..aEnd and bStart..bEnd) overlap,
 * respecting a symmetric preparation/cleaning buffer around existing bookings.
 */
export function intervalsOverlapWithBuffer(params: {
  existingStartMs: number
  existingEndMs: number
  candidateStartMs: number
  candidateEndMs: number
  bufferMinutes?: number
}): boolean {
  const bufMs = Math.max(0, Number(params.bufferMinutes ?? 0)) * 60 * 1000
  const blockedStart = params.existingStartMs - bufMs
  const blockedEnd = params.existingEndMs + bufMs
  return params.candidateStartMs < blockedEnd && params.candidateEndMs > blockedStart
}
