// ============================================================
// POST /api/public/consultation
// Real server-validated B2B consultation & demo request endpoint.
// Stores requests in private Vercel Blob (state/consultations_v1.json)
// and notifies platform owner Telegram if configured.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { z } from 'zod'
import { ratelimit } from '@/lib/ratelimit'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export const dynamic = 'force-dynamic'

const CONSULTATIONS_BLOB_PATH = 'state/consultations_v1.json'

const consultationSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  companyName: z.string().trim().min(2, 'Company name is required').max(140),
  businessEmail: z.string().trim().email('Enter a valid business email').max(160),
  whatsappNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-().]/g, ''))
    .refine((v) => /^\+?[1-9]\d{6,14}$/.test(v), 'Enter a valid WhatsApp number with country code'),
  industry: z.enum(['yacht', 'rental', 'chauffeur', 'stays', 'multi']),
  country: z.string().trim().min(2, 'Country is required').max(80),
  message: z.string().trim().max(1500).optional().default(''),
  planInterest: z.string().trim().max(60).optional().default(''),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Consent is required to submit a request' }),
  }),
  websiteHoneypot: z.string().max(100).optional().default(''),
})

export interface ConsultationRecord {
  id: string
  full_name: string
  company_name: string
  business_email: string
  whatsapp_number: string
  industry: string
  country: string
  message: string
  plan_interest: string
  created_at: string
  source_ip_hash: string
}

let memoryConsultations: ConsultationRecord[] = []

export async function POST(request: NextRequest) {
  try {
    const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rl = await ratelimit.limit(`consult:${ip}`)
    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please try again shortly.' },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => null)
    const parsed = consultationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid consultation details',
          details: parsed.error.flatten(),
        },
        { status: 400 }
      )
    }

    // Silent honeypot check for spam bots
    if (parsed.data.websiteHoneypot.trim().length > 0) {
      return NextResponse.json({ success: false, error: 'Request rejected' }, { status: 400 })
    }

    const record: ConsultationRecord = {
      id: `con_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      full_name: parsed.data.fullName,
      company_name: parsed.data.companyName,
      business_email: parsed.data.businessEmail,
      whatsapp_number: parsed.data.whatsappNumber.startsWith('+')
        ? parsed.data.whatsappNumber
        : `+${parsed.data.whatsappNumber}`,
      industry: parsed.data.industry,
      country: parsed.data.country,
      message: parsed.data.message || '',
      plan_interest: parsed.data.planInterest || '',
      created_at: new Date().toISOString(),
      source_ip_hash: ip.slice(0, 12),
    }

    let persisted = false
    if (isBlobConfigured()) {
      const existing = (await readBlobJson<ConsultationRecord[]>(CONSULTATIONS_BLOB_PATH)) || []
      const next = [record, ...existing].slice(0, 300)
      persisted = await writeBlobJson(CONSULTATIONS_BLOB_PATH, next)
    } else {
      memoryConsultations = [record, ...memoryConsultations].slice(0, 100)
      persisted = true
    }

    const botToken = (
      process.env.PLATFORM_TELEGRAM_BOT_TOKEN ||
      process.env.TELEGRAM_BOT_TOKEN ||
      ''
    ).trim()
    const chatId = (
      process.env.PLATFORM_TELEGRAM_CHAT_ID ||
      process.env.TELEGRAM_CHAT_ID ||
      ''
    ).trim()

    let telegramSent = false
    if (botToken && chatId) {
      const text =
        `🤝 NEW B2B CONSULTATION REQUEST\n` +
        `Name: ${record.full_name}\n` +
        `Company: ${record.company_name}\n` +
        `Email: ${record.business_email}\n` +
        `WhatsApp: ${record.whatsapp_number}\n` +
        `Industry: ${record.industry} | Country: ${record.country}\n` +
        (record.plan_interest ? `Plan: ${record.plan_interest}\n` : '') +
        (record.message ? `Message: ${record.message}` : '')

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text }),
        })
        telegramSent = tgRes.ok
      } catch {}
    }

    if (!persisted && !telegramSent) {
      return NextResponse.json(
        {
          success: false,
          error: 'Consultation intake storage is temporarily unavailable. Please try again later.',
        },
        { status: 503 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        id: record.id,
        persisted,
        telegramSent,
      },
    })
  } catch (err) {
    console.error('Consultation submission error:', err)
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
