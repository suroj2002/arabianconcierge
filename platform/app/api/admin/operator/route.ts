// ============================================================
// GET /api/admin/operator - Get operator profile & payment settings
// PATCH /api/admin/operator - Update payment mode, payment link, Telegram ID
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { data: operator } = await supabase
      .from('operators')
      .select('*')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const { stripe_account_id, ...safeOperator } = operator
    return NextResponse.json({ success: true, data: safeOperator })
  } catch (error) {
    console.error('Admin operator get error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { data: operator } = await supabase
      .from('operators')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const body = await request.json()
    const allowedFields = [
      'brand_name',
      'whatsapp',
      'telegram_chat_id',
      'market',
      'niche',
      'default_lang',
      'theme',
      'payment_mode',
      'payment_link_url',
      'usdt_trc20_wallet',
      'commission_rate',
      'settings',
    ]

    const updateData: Record<string, any> = {}
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field] === '' ? null : body[field]
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ success: false, error: 'No valid fields to update' }, { status: 400 })
    }

    updateData.updated_at = new Date().toISOString()

    const { data, error } = await supabase
      .from('operators')
      .update(updateData)
      .eq('id', operator.id)
      .select()
      .single()

    if (error) throw error

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      action: 'operator_updated',
      new_data: updateData,
    })

    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('Admin operator update error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
