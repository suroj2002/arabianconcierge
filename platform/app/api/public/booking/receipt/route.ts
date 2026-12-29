// ============================================================
// POST /api/public/booking/receipt
// Step-2: client submits payment receipt ref / file name after paying via
// the operator's payment link. Server immediately notifies BOTH the
// operator and the platform owner on Telegram (with the AI chat history),
// so the lead is never dependent on the client manually pressing WhatsApp.
// NOTE: a receipt reference is UNVERIFIED — the operator must still check
// the actual bank/Ziina SMS before locking the slot (anti-fake shield).
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { z } from 'zod'
import { sendTelegramNotification } from '@/lib/telegram/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import { getAdminStateBlob, updateBookingInAdminBlob } from '@/lib/admin-state-store'
import { ratelimit } from '@/lib/ratelimit'

const TRON_USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'

async function verifyTronUsdtTxOnChain(
  txHashRaw: string,
  expectedWalletRaw: string
): Promise<{ verified: boolean; usdtAmount?: number; reason?: string }> {
  const txHash = txHashRaw.trim().replace(/^0x/i, '')
  const expectedWallet = expectedWalletRaw.trim()
  if (!/^[a-fA-F0-9]{64}$/.test(txHash) || !expectedWallet.startsWith('T')) {
    return { verified: false, reason: 'not_tron_txid' }
  }
  try {
    const res = await fetch(
      `https://apilist.tronscanapi.com/api/transaction-info?hash=${txHash}`,
      { cache: 'no-store' }
    )
    if (!res.ok) return { verified: false, reason: 'tronscan_unreachable' }
    const data: any = await res.json()
    if (!data || data.contractRet !== 'SUCCESS') {
      return { verified: false, reason: data?.contractRet || 'tx_not_confirmed' }
    }
    const transfers: any[] = Array.isArray(data.trc20TransferInfo) ? data.trc20TransferInfo : []
    const matched = transfers.find(
      (tr) =>
        String(tr?.to_address || '') === expectedWallet &&
        (String(tr?.contract_address || '') === TRON_USDT_CONTRACT ||
          String(tr?.symbol || '').toUpperCase() === 'USDT')
    )
    if (!matched) {
      return { verified: false, reason: 'recipient_or_token_mismatch' }
    }
    const decimals = Number(matched.decimals ?? 6)
    const usdtAmount = Number(matched.amount_str || 0) / Math.pow(10, decimals)
    if (!(usdtAmount > 0)) return { verified: false, reason: 'zero_amount' }
    return { verified: true, usdtAmount }
  } catch {
    return { verified: false, reason: 'verify_error' }
  }
}

const receiptSchema = z.object({
  refCode: z.string().regex(/^[A-F0-9]{8}$/i, 'Invalid booking reference'),
  brandName: z.string().min(1).max(120),
  operatorWhatsApp: z.string().max(32).optional(),
  itemName: z.string().min(1).max(160),
  variantLabel: z.string().max(120).optional(),
  customerName: z.string().min(2).max(100),
  customerPhone: z.string().min(7).max(24),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().max(16),
  depositFormatted: z.string().min(1).max(48),
  totalFormatted: z.string().min(1).max(48),
  currency: z.string().max(8).default('AED'),
  paymentReference: z.string().max(240).optional(),
  receiptFileName: z.string().max(180).optional(),
  extraInfo: z.string().max(1000).optional(),
  aiChatSummary: z.string().max(1500).optional(),
})

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rate = await ratelimit.limit(`receipt:${ip}`)
    if (!rate.success) {
      return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 })
    }

    const body = await request.json().catch(() => null)
    const validation = receiptSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid receipt data', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const input = validation.data
    const runtimeCfg = await getRuntimeSettings()
    const configuredWallet = (
      runtimeCfg.usdt_trc20_wallet ||
      process.env.NEXT_PUBLIC_USDT_WALLET ||
      ''
    ).trim()

    // Automatic Real On-Chain TRON USDT Verification when a 64-char TXID & TRC20 wallet are present!
    let onChainVerified = false
    let onChainUsdt = 0
    if (input.paymentReference && configuredWallet.startsWith('T')) {
      // Prevent TXID replay across bookings
      const blobState = await getAdminStateBlob()
      const cleanTx = input.paymentReference.trim().toLowerCase()
      const alreadyUsed = (blobState?.bookings || []).some(
        (b) =>
          b.id.slice(0, 8).toUpperCase() !== input.refCode.toUpperCase() &&
          (b.extra_info || '').toLowerCase().includes(cleanTx)
      )
      if (!alreadyUsed) {
        const check = await verifyTronUsdtTxOnChain(input.paymentReference, configuredWallet)
        if (check.verified && check.usdtAmount) {
          onChainVerified = true
          onChainUsdt = check.usdtAmount
        }
      }
    }

    // Attach receipt reference, on-chain badge & KYC document info directly to the booking row in /admin Blob state
    const extraNotes = [
      onChainVerified ? `✅ ON-CHAIN VERIFIED (${onChainUsdt.toFixed(2)} USDT TRC20)` : '',
      input.extraInfo || '',
      input.paymentReference ? `Receipt Ref: ${input.paymentReference}` : '',
      input.receiptFileName ? `Files: ${input.receiptFileName}` : '',
    ]
      .filter(Boolean)
      .join(' · ')

    await updateBookingInAdminBlob(input.refCode, {
      ...(onChainVerified ? { payment_status: 'deposit_paid' } : {}),
      ...(extraNotes ? { extra_info: extraNotes } : {}),
    })

    const notified = await sendTelegramNotification({
      type: onChainVerified ? 'booking_confirmed' : 'receipt_submitted',
      operatorId: 'receipt-step2',
      operatorBrand: input.brandName,
      operatorWhatsApp: input.operatorWhatsApp || '',
      operatorTelegramChatId: runtimeCfg.telegram_chat_id || null,
      booking: {
        // refCode is 8 chars; telegram template slices id to 8 for display
        id: input.refCode.toUpperCase().padEnd(8, '0'),
        itemName: input.itemName,
        variantLabel: input.variantLabel || null,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        startDate: input.startDate,
        startTime: input.startTime,
        totalCents: 0,
        depositCents: 0,
        currency: input.currency,
        depositFormatted: input.depositFormatted,
        totalFormatted: input.totalFormatted,
        paymentReference: input.paymentReference || null,
        receiptFileName: input.receiptFileName || null,
        extraInfo: input.extraInfo || null,
        aiChatSummary: input.aiChatSummary || null,
      },
    })

    // Always 200: the WhatsApp manual send remains as fallback if Telegram is not configured.
    return NextResponse.json({
      success: true,
      data: { notified, onChainVerified, onChainUsdt: onChainVerified ? onChainUsdt : undefined },
    })
  } catch (error) {
    console.error('Receipt notification error:', error)
    return NextResponse.json({ success: false, error: 'Unable to deliver receipt notification' }, { status: 500 })
  }
}
