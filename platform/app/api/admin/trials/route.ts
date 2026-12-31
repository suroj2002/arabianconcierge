// ============================================================
// GET  /api/admin/trials -> List all broker 3-min trial links & activity
// POST /api/admin/trials -> Create new signed link OR grant_3min / revoke / restore / delete
// Strictly protected by Master Admin authentication.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  DEFAULT_TRIAL_VOICE_SEC,
  createTrialLink,
  getTrialLinks,
  toTrialLinkView,
  updateTrialAdminAction,
} from '@/lib/trial-links-store'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const rows = await getTrialLinks()
  return NextResponse.json({
    success: true,
    data: {
      trials: rows.map(toTrialLinkView),
    },
  })
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => null)
    const action = String(body?.action || 'create')

    if (action === 'create') {
      const brand_name = String(body?.brand_name || '').trim()
      if (!brand_name) {
        return NextResponse.json(
          { success: false, error: 'Broker brand name is required' },
          { status: 400 }
        )
      }
      const rawNiche = String(body?.niche || 'yacht')
      const niche: NicheId =
        rawNiche === 'rental' || rawNiche === 'stays' || rawNiche === 'chauffeur'
          ? rawNiche
          : 'yacht'
      const rawMarket = String(body?.market || 'dubai')
      const market: MarketId =
        rawMarket === 'riyadh' ||
        rawMarket === 'jeddah' ||
        rawMarket === 'doha' ||
        rawMarket === 'muscat'
          ? rawMarket
          : 'dubai'
      const rawLang = String(body?.lang || 'en')
      const lang: Lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
      const whatsapp = String(body?.whatsapp || '').trim()

      const created = await createTrialLink({
        brand_name,
        niche,
        market,
        whatsapp,
        lang,
        voice_limit_sec: DEFAULT_TRIAL_VOICE_SEC,
      })

      const all = await getTrialLinks()
      return NextResponse.json({
        success: true,
        data: {
          created,
          trials: all.map(toTrialLinkView),
        },
      })
    }

    if (
      action === 'grant_3min' ||
      action === 'revoke' ||
      action === 'restore' ||
      action === 'delete'
    ) {
      const id = String(body?.id || '').trim()
      if (!id) {
        return NextResponse.json({ success: false, error: 'Missing trial id' }, { status: 400 })
      }
      const updated = await updateTrialAdminAction({ id, action })
      if (!updated) {
        return NextResponse.json({ success: false, error: 'Trial link not found' }, { status: 404 })
      }
      return NextResponse.json({ success: true, data: { trials: updated } })
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 })
  } catch (err) {
    console.error('Admin trials API error:', err)
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
