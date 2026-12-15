// ============================================================
// POST /api/admin/stripe/connect — Stripe Connect Express onboarding
// Creates (once) a connected Express account for the operator, stores its id,
// and returns an onboarding Account Link. Deposits for this operator then
// settle to their connected account via transfer_data (booking-engine),
// minus the platform commission_rate set in operators.
// account.updated webhook flips operators.stripe_onboarding_complete.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isStripeConfigured, stripe } from '@/lib/stripe/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    if (!isStripeConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Stripe is not configured on this deployment (platform STRIPE_SECRET_KEY missing).' },
        { status: 503 }
      )
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { data: operator } = await supabase
      .from('operators')
      .select('id, brand_name, stripe_account_id, stripe_onboarding_complete')
      .eq('id', user.id)
      .single()
    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    let accountId = operator.stripe_account_id as string | null
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: 'express',
        metadata: { operator_id: operator.id },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
      })
      accountId = account.id
      const { error } = await supabase
        .from('operators')
        .update({ stripe_account_id: accountId, updated_at: new Date().toISOString() })
        .eq('id', operator.id)
      if (error) throw error
    }

    const origin =
      request.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    const link = await stripe.accountLinks.create({
      account: accountId,
      type: 'account_onboarding',
      refresh_url: `${origin}/admin?tab=settings&connect=refresh`,
      return_url: `${origin}/admin?tab=settings&connect=done`,
    })

    return NextResponse.json({
      success: true,
      data: { url: link.url, accountId, onboardingComplete: Boolean(operator.stripe_onboarding_complete) },
    })
  } catch (error) {
    console.error('Stripe Connect onboarding error:', error)
    return NextResponse.json({ success: false, error: 'Failed to start Stripe onboarding' }, { status: 500 })
  }
}
