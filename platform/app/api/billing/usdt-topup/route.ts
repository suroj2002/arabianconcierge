// ============================================================
// POST /api/billing/usdt-topup
// Instant On-Chain TRON USDT (TRC20) Top-Up Settlement for Brokers
//  - Verifies confirmed USDT transfer on Tronscan strictly to
//    PLATFORM_USDT_TRC20_WALLET (platform owner's wallet — never broker's customer wallet)
//  - Enforces retail package price match ($12 / $49 / $129) & anti-replay TXID lock
//  - Unlocks exact Voice AI minutes on the server immediately (0.5s)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  getInstanceBillingState,
  getServerVoiceBalance,
  saveInstanceBillingState,
} from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

const TRON_USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'

const PACKAGES: Record<string, { minutes: number; priceUsd: number }> = {
  pack_100: { minutes: 100, priceUsd: 12 },
  pack_500: { minutes: 500, priceUsd: 49 },
  pack_1500: { minutes: 1500, priceUsd: 129 },
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const platformWallet = (process.env.PLATFORM_USDT_TRC20_WALLET || '').trim()
  if (!platformWallet || !platformWallet.startsWith('T')) {
    return NextResponse.json(
      {
        success: false,
        error: 'PLATFORM_USDT_TRC20_WALLET is not configured on this instance yet.',
      },
      { status: 503 }
    )
  }

  const body = await request.json().catch(() => null)
  const packageId = String(body?.packageId || '').trim()
  const rawTxid = String(body?.txid || '')
    .trim()
    .replace(/^0x/i, '')

  const pkg = PACKAGES[packageId]
  if (!pkg) {
    return NextResponse.json({ success: false, error: 'Invalid package selected' }, { status: 400 })
  }
  if (!/^[a-fA-F0-9]{64}$/.test(rawTxid)) {
    return NextResponse.json(
      { success: false, error: 'Enter a valid 64-character TRON (TRC20) TXID hash.' },
      { status: 400 }
    )
  }

  const txKey = `tron_${rawTxid.toLowerCase()}`
  const state = await getInstanceBillingState()
  if (state.processed_transaction_ids.includes(txKey)) {
    return NextResponse.json(
      { success: false, error: 'This TXID has already been redeemed.' },
      { status: 409 }
    )
  }

  try {
    const res = await fetch(
      `https://apilist.tronscanapi.com/api/transaction-info?hash=${rawTxid}`,
      { cache: 'no-store' }
    )
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: 'Tronscan network check temporarily unavailable. Retry in 10s.' },
        { status: 502 }
      )
    }
    const data: any = await res.json()
    if (!data || data.contractRet !== 'SUCCESS') {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction is not yet confirmed on TRON blockchain. Wait ~15 seconds and retry.',
        },
        { status: 422 }
      )
    }

    const transfers: any[] = Array.isArray(data.trc20TransferInfo) ? data.trc20TransferInfo : []
    const matched = transfers.find(
      (tr) =>
        String(tr?.to_address || '') === platformWallet &&
        (String(tr?.contract_address || '') === TRON_USDT_CONTRACT ||
          String(tr?.symbol || '').toUpperCase() === 'USDT')
    )

    if (!matched) {
      return NextResponse.json(
        {
          success: false,
          error: 'Transfer recipient or token does not match the official platform USDT (TRC20) address.',
        },
        { status: 422 }
      )
    }

    const decimals = Number(matched.decimals ?? 6)
    const usdtAmount = Number(matched.amount_str || 0) / Math.pow(10, decimals)
    if (usdtAmount + 0.5 < pkg.priceUsd) {
      return NextResponse.json(
        {
          success: false,
          error: `Paid amount (${usdtAmount.toFixed(2)} USDT) is less than package price ($${pkg.priceUsd}).`,
        },
        { status: 422 }
      )
    }

    await saveInstanceBillingState({
      ...state,
      status: 'active',
      credited_voice_minutes: state.credited_voice_minutes + pkg.minutes,
      processed_transaction_ids: [txKey, ...state.processed_transaction_ids],
    })

    // Optional alert to platform owner Telegram when a broker tops up
    const botToken = (
      process.env.PLATFORM_TELEGRAM_BOT_TOKEN ||
      process.env.TELEGRAM_BOT_TOKEN ||
      ''
    ).trim()
    const ownerChatId = (
      process.env.PLATFORM_TELEGRAM_CHAT_ID ||
      process.env.TELEGRAM_CHAT_ID ||
      ''
    ).trim()
    if (botToken && ownerChatId) {
      const msg =
        `💎 *VOICE AI PACKAGE PURCHASED (USDT TRC20)*\n` +
        `📦 *Package:* +${pkg.minutes} min ($${pkg.priceUsd})\n` +
        `💵 *Received:* ${usdtAmount.toFixed(2)} USDT\n` +
        `🔗 *TXID:* \`${rawTxid}\``
      fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ownerChatId, text: msg, parse_mode: 'Markdown' }),
      }).catch(() => {})
    }

    const updatedBalance = await getServerVoiceBalance()
    return NextResponse.json({
      success: true,
      data: {
        addedMinutes: pkg.minutes,
        usdtAmount,
        balance: updatedBalance,
      },
    })
  } catch (err) {
    console.error('USDT topup verification error:', err)
    return NextResponse.json({ success: false, error: 'Verification error' }, { status: 500 })
  }
}
