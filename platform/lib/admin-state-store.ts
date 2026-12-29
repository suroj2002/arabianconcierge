// ============================================================
// Server-Side Admin State Store (Private Vercel Blob)
// Bridges Storefront Bookings <-> Step-2 Receipt/KYC <-> Telegram 1-Click Verify <-> /admin Dashboard
// ============================================================
import { readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export const ADMIN_STATE_BLOB_PATH = 'state/admin_state_v1.json'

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

export interface SyncedAdminState {
  fleet: SyncedFleetRow[]
  bookings: SyncedBookingRow[]
  updated_at: string
}

export async function getAdminStateBlob(): Promise<SyncedAdminState | null> {
  return readBlobJson<SyncedAdminState>(ADMIN_STATE_BLOB_PATH)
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
  patch: Partial<Pick<SyncedBookingRow, 'payment_status' | 'extra_info'>>
): Promise<boolean> {
  try {
    const existing = await getAdminStateBlob()
    if (!existing || !Array.isArray(existing.bookings)) return false
    const needle = idOrRefCode.trim().toUpperCase()
    let matchedItemId: string | null = null
    let updated = false

    const nextBookings = existing.bookings.map((b) => {
      const ref = b.id.slice(0, 8).toUpperCase()
      if (b.id.toUpperCase() === needle || ref === needle) {
        updated = true
        matchedItemId = b.item_id
        return {
          ...b,
          ...(patch.payment_status ? { payment_status: patch.payment_status } : {}),
          ...(patch.extra_info !== undefined ? { extra_info: patch.extra_info } : {}),
        }
      }
      return b
    })

    if (!updated) return false

    let nextFleet = Array.isArray(existing.fleet) ? existing.fleet : []
    if (matchedItemId && (patch.payment_status === 'deposit_paid' || patch.payment_status === 'cancelled')) {
      const lockIt = patch.payment_status === 'deposit_paid'
      nextFleet = nextFleet.map((f) =>
        f.id === matchedItemId
          ? {
              ...f,
              status: lockIt ? 'booked' : 'available',
              units_available: lockIt ? 0 : Math.max(1, f.units_total || 1),
            }
          : f
      )
    }

    await writeBlobJson(ADMIN_STATE_BLOB_PATH, {
      fleet: nextFleet,
      bookings: nextBookings,
      updated_at: new Date().toISOString(),
    })
    return true
  } catch (err) {
    console.error('updateBookingInAdminBlob error:', err)
    return false
  }
}
