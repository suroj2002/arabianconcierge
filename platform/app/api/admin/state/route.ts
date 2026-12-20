// ============================================================
// GET  /api/admin/state -> Load synced fleet & bookings from private Vercel Blob
// POST /api/admin/state -> Save synced fleet & bookings to private Vercel Blob
// Ensures edits made on desktop appear immediately on mobile & every device
// even before Supabase is connected.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export const dynamic = 'force-dynamic'

const STATE_BLOB_PATH = 'state/admin_state_v1.json'

interface SyncedAdminState {
  fleet: unknown[]
  bookings: unknown[]
  updated_at: string
}

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  const state = await readBlobJson<SyncedAdminState>(STATE_BLOB_PATH)
  return NextResponse.json({
    success: true,
    data: state,
    persistedGlobally: isBlobConfigured(),
  })
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await request.json()
    const fleet = Array.isArray(body?.fleet) ? body.fleet : null
    const bookings = Array.isArray(body?.bookings) ? body.bookings : null
    if (!fleet && !bookings) {
      return NextResponse.json({ success: false, error: 'Invalid state payload' }, { status: 400 })
    }

    const existing = await readBlobJson<SyncedAdminState>(STATE_BLOB_PATH)
    const nextState: SyncedAdminState = {
      fleet: fleet ?? existing?.fleet ?? [],
      bookings: bookings ?? existing?.bookings ?? [],
      updated_at: new Date().toISOString(),
    }

    const persistedGlobally = await writeBlobJson(STATE_BLOB_PATH, nextState)
    return NextResponse.json({
      success: true,
      data: nextState,
      persistedGlobally,
    })
  } catch (err) {
    console.error('Save admin state error:', err)
    return NextResponse.json({ success: false, error: 'Failed to save state' }, { status: 500 })
  }
}
