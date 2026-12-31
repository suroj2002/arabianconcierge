// ============================================================
// Server-Side Admin State Store (Private Vercel Blob)
// Bridges Storefront Bookings <-> Step-2 Receipt/KYC <-> Telegram 1-Click Verify <-> /admin Dashboard
// ============================================================
import { readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import {
  computeBookingWindowMs,
  intervalsOverlapWithBuffer,
} from '@/lib/booking-overlap'
import type { MarketId } from '@/lib/types/database'

export const ADMIN_STATE_BLOB_PATH = 'state/admin_state_v1.json'
export const BLOB_HOLD_WINDOW_MS = 15 * 60 * 1000

export interface SyncedFleetRow {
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

export interface SyncedBookingRow {
  id: string
  item_id: string
  resource_id?: string | null
  variant_id?: string | null
  variant_label?: string | null
  operator_brand?: string | null
  operator_whatsapp?: string | null
  stripe_session_id?: string | null
  stripe_payment_intent_id?: string | null
  customer_name: string
  customer_phone: string
  start_date: string
  end_date?: string | null
  start_time: string
  duration_value?: string | null
  start_at_ms?: number | null
  end_at_ms?: number | null
  booking_mode?: 'instant_booking' | 'request_to_book'
  payment_flow?: 'flow_a_broker'
  total_cents: number
  deposit_cents: number
  currency: string
  payment_status: string
  extra_info?: string | null
  created_at: string
  items?: { name?: string } | null
}

export interface SyncedAdminState {
  fleet: SyncedFleetRow[]
  bookings: SyncedBookingRow[]
  updated_at: string
}

function isSyntheticDemoBooking(b: SyncedBookingRow): boolean {
  if (!b || !b.id) return true
  if (b.id.includes('-demo-')) return true
  if (b.customer_name === 'QA Test' || b.customer_name === 'Test Verification') return true
  return false
}

export async function getAdminStateBlob(): Promise<SyncedAdminState | null> {
  const raw = await readBlobJson<SyncedAdminState>(ADMIN_STATE_BLOB_PATH)
  if (!raw) return null
  return {
    ...raw,
    bookings: Array.isArray(raw.bookings)
      ? raw.bookings.filter((b) => !isSyntheticDemoBooking(b))
      : [],
  }
}

/**
 * Checks whether an active paid booking or unexpired 15-minute checkout hold
 * already exists for the same (itemId, variantId, startDate) in Blob mode.
 * Unpaid holds older than 15 minutes automatically expire so abandoned tabs
 * never block genuine buyers.
 */
export async function findConflictingBlobBooking(params: {
  itemId: string
  variantId?: string | null
  startDate: string
  endDate?: string | null
  startTime?: string | null
  durationValue?: string | null
  market?: MarketId
  bufferMinutes?: number
}): Promise<{ reason: 'paid' | 'hold'; booking: SyncedBookingRow } | null> {
  try {
    const existing = await getAdminStateBlob()
    const bookings = Array.isArray(existing?.bookings) ? existing!.bookings : []
    const now = Date.now()
    const reqVariant = (params.variantId || '').trim()
    const candidateWindow = computeBookingWindowMs({
      startDate: params.startDate,
      endDate: params.endDate,
      startTime: params.startTime,
      durationValue: params.durationValue,
      market: params.market,
    })

    for (const b of bookings) {
      const samePhysicalResource =
        (b.resource_id && b.resource_id === `${params.itemId}:${reqVariant || 'default'}`) ||
        (b.item_id === params.itemId &&
          (!reqVariant || !(b.variant_id || '').trim() || reqVariant === (b.variant_id || '').trim()))
      if (!samePhysicalResource) continue

      const existingWindow =
        b.start_at_ms && b.end_at_ms
          ? { startMs: b.start_at_ms, endMs: b.end_at_ms }
          : computeBookingWindowMs({
              startDate: b.start_date,
              endDate: b.end_date,
              startTime: b.start_time,
              durationValue: b.duration_value,
              market: params.market,
            })

      const overlaps = intervalsOverlapWithBuffer({
        existingStartMs: existingWindow.startMs,
        existingEndMs: existingWindow.endMs,
        candidateStartMs: candidateWindow.startMs,
        candidateEndMs: candidateWindow.endMs,
        bufferMinutes: params.bufferMinutes ?? 0,
      })
      if (!overlaps) continue

      if (b.payment_status === 'deposit_paid' || b.payment_status === 'full_paid') {
        return { reason: 'paid', booking: b }
      }

      if (b.payment_status === 'awaiting_verification' || b.payment_status === 'pending') {
        const createdMs = Date.parse(b.created_at || '')
        if (Number.isFinite(createdMs) && now - createdMs < BLOB_HOLD_WINDOW_MS) {
          return { reason: 'hold', booking: b }
        }
      }
    }
    return null
  } catch (err) {
    console.error('findConflictingBlobBooking error:', err)
    return null
  }
}

export async function appendBookingToAdminBlob(row: SyncedBookingRow): Promise<void> {
  try {
    const existing = await getAdminStateBlob()
    const currentBookings = Array.isArray(existing?.bookings) ? existing!.bookings : []
    const deduped = [row, ...currentBookings.filter((b) => b.id !== row.id)].slice(0, 200)
    await writeBlobJson(ADMIN_STATE_BLOB_PATH, {
      fleet: Array.isArray(existing?.fleet) ? existing!.fleet : [],
      bookings: deduped,
      updated_at: new Date().toISOString(),
    })
  } catch (err) {
    console.error('appendBookingToAdminBlob error:', err)
  }
}

export async function updateBookingInAdminBlob(
  idOrRefCode: string,
  patch: Partial<
    Pick<
      SyncedBookingRow,
      'payment_status' | 'extra_info' | 'stripe_session_id' | 'stripe_payment_intent_id'
    >
  >
): Promise<boolean> {
  try {
    const existing = await getAdminStateBlob()
    if (!existing || !Array.isArray(existing.bookings)) return false
    const needle = idOrRefCode.trim().toUpperCase()
    let updated = false

    const nextBookings = existing.bookings.map((b) => {
      const ref = b.id.slice(0, 8).toUpperCase()
      if (b.id.toUpperCase() === needle || ref === needle) {
        updated = true
        return {
          ...b,
          ...(patch.payment_status ? { payment_status: patch.payment_status } : {}),
          ...(patch.extra_info !== undefined ? { extra_info: patch.extra_info } : {}),
          ...(patch.stripe_session_id !== undefined
            ? { stripe_session_id: patch.stripe_session_id }
            : {}),
          ...(patch.stripe_payment_intent_id !== undefined
            ? { stripe_payment_intent_id: patch.stripe_payment_intent_id }
            : {}),
        }
      }
      return b
    })

    if (!updated) return false

    await writeBlobJson(ADMIN_STATE_BLOB_PATH, {
      fleet: Array.isArray(existing.fleet) ? existing.fleet : [],
      bookings: nextBookings,
      updated_at: new Date().toISOString(),
    })
    return true
  } catch (err) {
    console.error('updateBookingInAdminBlob error:', err)
    return false
  }
}

/**
 * Verifies exact charged amount & currency and atomically transitions a Blob
 * booking to 'deposit_paid' with idempotency (alreadyPaid=true on duplicate
 * webhook/poller hits so notifications fire once).
 */
export async function confirmBlobStripePayment(params: {
  bookingId: string
  sessionId?: string | null
  paymentIntentId?: string | null
  paidAmountCents?: number | null
  paidCurrency?: string | null
}): Promise<{
  ok: boolean
  alreadyPaid?: boolean
  reason?: 'not_found' | 'amount_mismatch' | 'currency_mismatch' | 'write_error'
  booking?: SyncedBookingRow
}> {
  try {
    const existing = await getAdminStateBlob()
    if (!existing || !Array.isArray(existing.bookings)) {
      return { ok: false, reason: 'not_found' }
    }
    const needle = params.bookingId.trim().toUpperCase()
    const target = existing.bookings.find(
      (b) => b.id.toUpperCase() === needle || b.id.slice(0, 8).toUpperCase() === needle
    )
    if (!target) {
      return { ok: false, reason: 'not_found' }
    }

    if (
      params.paidAmountCents != null &&
      target.deposit_cents > 0 &&
      Math.round(params.paidAmountCents) !== Math.round(target.deposit_cents)
    ) {
      console.error(
        `Blob Stripe amount mismatch booking=${target.id} expected=${target.deposit_cents} got=${params.paidAmountCents}`
      )
      return { ok: false, reason: 'amount_mismatch' }
    }

    if (
      params.paidCurrency &&
      target.currency &&
      params.paidCurrency.toUpperCase() !== target.currency.toUpperCase()
    ) {
      console.error(
        `Blob Stripe currency mismatch booking=${target.id} expected=${target.currency} got=${params.paidCurrency}`
      )
      return { ok: false, reason: 'currency_mismatch' }
    }

    const alreadyPaid =
      target.payment_status === 'deposit_paid' || target.payment_status === 'full_paid'

    const updatedBooking: SyncedBookingRow = {
      ...target,
      payment_status: alreadyPaid ? target.payment_status : 'deposit_paid',
      stripe_session_id: params.sessionId || target.stripe_session_id || null,
      stripe_payment_intent_id:
        params.paymentIntentId || target.stripe_payment_intent_id || null,
    }

    if (
      !alreadyPaid ||
      (params.paymentIntentId && !target.stripe_payment_intent_id) ||
      (params.sessionId && !target.stripe_session_id)
    ) {
      const nextBookings = existing.bookings.map((b) =>
        b.id === target.id ? updatedBooking : b
      )
      await writeBlobJson(ADMIN_STATE_BLOB_PATH, {
        fleet: Array.isArray(existing.fleet) ? existing.fleet : [],
        bookings: nextBookings,
        updated_at: new Date().toISOString(),
      })
    }

    return { ok: true, alreadyPaid, booking: updatedBooking }
  } catch (err) {
    console.error('confirmBlobStripePayment error:', err)
    return { ok: false, reason: 'write_error' }
  }
}

/**
 * Releases an unpaid ('awaiting_verification' | 'pending') hold when a client
 * cancels checkout or a Stripe session expires. Never touches paid bookings.
 */
export async function releaseUnpaidBlobHold(idOrRefCode: string): Promise<boolean> {
  try {
    const existing = await getAdminStateBlob()
    if (!existing || !Array.isArray(existing.bookings)) return false
    const needle = idOrRefCode.trim().toUpperCase()
    let released = false

    const nextBookings = existing.bookings.map((b) => {
      const ref = b.id.slice(0, 8).toUpperCase()
      if (
        (b.id.toUpperCase() === needle || ref === needle) &&
        (b.payment_status === 'awaiting_verification' || b.payment_status === 'pending')
      ) {
        released = true
        return { ...b, payment_status: 'cancelled' }
      }
      return b
    })

    if (!released) return false

    await writeBlobJson(ADMIN_STATE_BLOB_PATH, {
      fleet: Array.isArray(existing.fleet) ? existing.fleet : [],
      bookings: nextBookings,
      updated_at: new Date().toISOString(),
    })
    return true
  } catch (err) {
    console.error('releaseUnpaidBlobHold error:', err)
    return false
  }
}
