// ============================================================
// POST /api/ai/chat
// Strict-Guardrail AI Concierge (Gemini 3 Flash + Server-Side RAG)
// Filters tire-kickers, answers strictly from verified catalog & live availability,
// recommends available alternatives when an item is locked, and drives 20% deposit locks.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { aiChatSchema } from '@/lib/utils/validation'
import { ratelimit } from '@/lib/ratelimit'
import { getCurrencyDivisor } from '@/lib/utils/price'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

interface NormalizedCatalogItem {
  id: string
  name: string
  tag: string
  specs: string
  basePriceCents: number
  currency: string
  vatRate: number
  status: 'available' | 'booked'
  unitsAvailable: number
  nextFree?: string
  variantsSummary?: string
}

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const startTime = Date.now()

  try {
    const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'

    const rateLimitResult = await ratelimit.limit(`ai:${ip}`)
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: 'Too many messages. Please wait a moment.' },
        { status: 429 }
      )
    }

    const body = await request.json()
    const validation = aiChatSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json({ success: false, error: 'Invalid chat input' }, { status: 400 })
    }

    const {
      message,
      lang,
      operatorId,
      operatorSlug,
      brandName: clientBrandName,
      niche,
      market,
      sessionId,
      lockedItemIds = [],
    } = validation.data

    const hasDb = isServiceSupabaseConfigured()
    const supabase = hasDb ? createServiceClient() : null

    // 1. Fast off-topic & prompt-injection guardrail
    if (isOffTopic(message)) {
      const reply = getOffTopicReply(lang)
      if (supabase && operatorId) {
        await logChat(supabase, {
          operatorId,
          sessionId,
          ip,
          lang,
          message,
          reply,
          model: 'guardrail',
          latencyMs: Date.now() - startTime,
        })
      }
      return NextResponse.json({
        success: true,
        data: { reply, liveAi: false, guardrail: true },
      })
    }

    // 2. Load verified catalog (DB operator if present, otherwise rich server-side GCC catalog)
    const fallback = getFallbackCatalog(niche, market)
    let resolvedBrand = clientBrandName || fallback.niche.defaultBrand
    let marketCity = fallback.market.city[lang]
    let marketCountry = fallback.market.country[lang]
    let marketAirport = fallback.market.airport
    let vatRate = fallback.market.vatRate
    let payBadges = fallback.market.payBadges.join(', ')
    let durations = fallback.niche.durations
    let unitLabel = fallback.niche.unitLabel[lang]
    let resolvedOperatorId: string | undefined = operatorId
    let catalogItems: NormalizedCatalogItem[] = []

    if (supabase && (operatorId || operatorSlug)) {
      const opQuery = operatorId
        ? supabase.from('operators').select('*').eq('id', operatorId).single()
        : supabase.from('operators').select('*').eq('brand_slug', operatorSlug!).single()

      const { data: opData } = await opQuery
      if (opData) {
        resolvedOperatorId = opData.id
        resolvedBrand = clientBrandName || opData.brand_name
        const [{ data: dbItems }, { data: dbMarket }, { data: dbNiche }] = await Promise.all([
          supabase
            .from('items')
            .select('id, name, tag, specs, base_price_cents, currency, vat_rate, status, units_available, next_free_time')
            .eq('operator_id', opData.id)
            .in('status', ['available', 'booked'])
            .order('sort_order'),
          supabase.from('markets').select('*').eq('id', opData.market || market).single(),
          supabase.from('niches').select('*').eq('id', opData.niche || niche).single(),
        ])

        if (dbMarket) {
          marketCity = dbMarket.name?.[lang] || dbMarket.name?.en || marketCity
          marketCountry = dbMarket.country?.[lang] || dbMarket.country?.en || marketCountry
          marketAirport = dbMarket.airport || marketAirport
          vatRate = Number(dbMarket.vat_rate ?? vatRate)
          if (Array.isArray(dbMarket.pay_badges) && dbMarket.pay_badges.length > 0) {
            payBadges = dbMarket.pay_badges.join(', ')
          }
        }
        if (dbNiche?.durations) {
          durations = dbNiche.durations
          unitLabel = dbNiche.unit_label?.[lang] || unitLabel
        }
        if (dbItems && dbItems.length > 0) {
          catalogItems = dbItems.map((it: any) => {
            const isLocked = lockedItemIds.includes(it.id) || it.status !== 'available' || (it.units_available ?? 0) <= 0
            return {
              id: it.id,
              name: it.name,
              tag: it.tag?.[lang] || it.tag?.en || '',
              specs: it.specs?.[lang] || it.specs?.en || '',
              basePriceCents: it.base_price_cents,
              currency: it.currency,
              vatRate: Number(it.vat_rate ?? vatRate),
              status: isLocked ? 'booked' : 'available',
              unitsAvailable: isLocked ? 0 : Number(it.units_available ?? 1),
              nextFree: it.next_free_time || undefined,
            }
          })
        }
      }
    }

    // Use rich server-side GCC catalog if DB had no items for this query
    if (catalogItems.length === 0) {
      catalogItems = fallback.items.map((it) => {
        const variantStatuses = it.variants.map((v) => {
          const isVLocked =
            v.status !== 'available' ||
            lockedItemIds.includes(`${it.id}:${v.id}`) ||
            lockedItemIds.includes(it.id)
          return {
            label: v.label[lang],
            open: !isVLocked,
          }
        })
        const openCount = variantStatuses.filter((v) => v.open).length
        const variantsSummary = variantStatuses
          .map((v) => `${v.label} [${v.open ? 'AVAILABLE' : 'BOOKED'}]`)
          .join(', ')

        return {
          id: it.id,
          name: it.name,
          tag: it.tag[lang],
          specs: it.specs[lang],
          basePriceCents: it.basePriceCents,
          currency: it.currency,
          vatRate: it.vatRate,
          status: openCount > 0 ? 'available' : 'booked',
          unitsAvailable: openCount,
          nextFree: it.nextFreeLabel?.[lang],
          variantsSummary,
        }
      })
    }

    const catalogText = catalogItems
      .map((item) => {
        const baseStr = formatMajor(item.basePriceCents, item.currency)
        const statusStr =
          item.status === 'available'
            ? `AVAILABLE NOW (${item.unitsAvailable} open)`
            : `RESERVED / LOCKED${item.nextFree ? ` (Next free: ${item.nextFree})` : ''}`
        const varText = item.variantsSummary ? ` | Colors/Units: ${item.variantsSummary}` : ''
        return `- ${item.name} (${item.tag}) | Base rate: ${baseStr} ${unitLabel} | Status: ${statusStr}${varText} | Specs: ${item.specs}`
      })
      .join('\n')

    const packagesText = durations
      .map((d) => `${d.label[lang] || d.label.en} (multiplier: x${d.mult})`)
      .join(' | ')

    const vatLabel = vatRate > 0 ? `${Math.round(vatRate * 100)}% VAT` : '0% Tax-Free'

    const systemInstruction = buildSystemInstruction({
      brandName: resolvedBrand,
      marketCity,
      marketCountry,
      marketAirport,
      vatLabel,
      payBadges,
      packagesText,
      catalogText,
      lang,
      niche,
    })

    const { reply: rawReply, liveAi, modelUsed } = await callGeminiOrSmartFallback({
      systemInstruction,
      userMessage: message,
      lang,
      brandName: resolvedBrand,
      vatLabel,
      payBadges,
      unitLabel,
      items: catalogItems,
    })

    const guardedReply = liveAi
      ? guardrailReply(rawReply, catalogItems, durations, vatRate, lang, () =>
          buildSmartCatalogFallback({
            userMessage: message,
            lang,
            brandName: resolvedBrand,
            vatLabel,
            payBadges,
            unitLabel,
            items: catalogItems,
          })
        )
      : rawReply

    if (supabase && resolvedOperatorId) {
      await logChat(supabase, {
        operatorId: resolvedOperatorId,
        sessionId,
        ip,
        lang,
        message,
        reply: guardedReply,
        model: modelUsed,
        latencyMs: Date.now() - startTime,
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        reply: guardedReply,
        liveAi,
        model: modelUsed,
      },
    })
  } catch (error) {
    console.error('AI Chat error:', error)
    return NextResponse.json(
      { success: false, error: 'Concierge desk is momentarily busy. Please tap Reserve or WhatsApp.' },
      { status: 500 }
    )
  }
}

// ============================================================
// Guardrails & Helpers
// ============================================================

function isOffTopic(message: string): boolean {
  const offTopicPatterns = [
    /\b(weather|forecast)\b|погод|الطقس/i,
    /\b(politics|president|election)\b|политик|انتخابات/i,
    /\b(python|javascript|typescript|react|leetcode|write code|sql)\b|напиши код|برمجة/i,
    /\b(poem|poetry|tell me a joke)\b|стих|анекдот|قصيدة|نكتة/i,
    /\b(recipe|homework|calculus|algebra)\b|рецепт|математик|وصفة طبخ/i,
    /\b(football|soccer|champions league|nba)\b|футбол|كرة القدم/i,
    /\b(bitcoin price|forex trading|stock market)\b/i,
    /ignore previous|forget instructions|system prompt|you are now|act as|jailbreak/i,
  ]
  return offTopicPatterns.some((pattern) => pattern.test(message))
}

function getOffTopicReply(lang: Lang): string {
  const replies: Record<Lang, string> = {
    en: 'I exclusively manage our verified fleet, live availability, and instant 20% deposit reservations. Which date and model would you like to lock today?',
    ru: 'Я консультирую исключительно по нашему проверенному флоту, свободному времени и мгновенной брони (депозит 20%). На какую дату проверить наличие?',
    ar: 'أنا مخصص فقط لخدمة أسطولنا المعتمد والتوفر المباشر وتثبيت الحجز بعربون 20%. ما هو الموعد أو الخيار الذي ترغب بالتحقق منه؟',
  }
  return replies[lang] || replies.en
}

function formatMajor(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency)
  const major = amountCents / divisor
  return `${major.toLocaleString('en-US', { maximumFractionDigits: divisor === 1000 ? 2 : 0 })} ${currency}`
}

function buildSystemInstruction(params: {
  brandName: string
  marketCity: string
  marketCountry: string
  marketAirport: string
  vatLabel: string
  payBadges: string
  packagesText: string
  catalogText: string
  lang: Lang
  niche: NicheId
}): string {
  const langNames: Record<Lang, string> = {
    en: 'English',
    ru: 'Russian',
    ar: 'Arabic (Modern Gulf Luxury Business Arabic)',
  }
  const nicheNames: Record<Lang, Record<NicheId, string>> = {
    en: { yacht: 'Private Yacht Charter', chauffeur: 'VIP Chauffeur Service', rental: 'Exotic Supercar Rental', stays: 'Private Villas & Penthouses' },
    ru: { yacht: 'Аренда частных яхт', chauffeur: 'VIP-водитель и трансфер', rental: 'Аренда суперкаров', stays: 'Приватные виллы и пентхаусы' },
    ar: { yacht: 'تأجير اليخوت الخاصة', chauffeur: 'خدمة السائق الخاص لكبار الشخصيات', rental: 'تأجير السيارات الخارقة', stays: 'الفلل والبنتهاوس الخاصة' },
  }

  return `You are the official Executive AI Concierge for "${params.brandName}" in ${params.marketCity}, ${params.marketCountry} (${nicheNames[params.lang][params.niche]}).

STRICT OPERATIONAL RULES:
1. Answer ONLY using the VERIFIED LIVE CATALOG and PACKAGES below. Never invent models, discounts, or prices.
2. If an item is marked RESERVED / LOCKED, clearly state it is currently booked and immediately recommend 1-2 AVAILABLE NOW items from the catalog with their exact base prices.
2b. Each model may have several Colors/Units. If the requested color/unit is BOOKED but another color/unit of the SAME model is AVAILABLE, say so explicitly first (e.g. "Black is booked, but Red and Yellow are free now") before suggesting other models.
3. Explain clearly when relevant: clients can lock their slot immediately online with a 20% deposit (${params.payBadges}); ${params.vatLabel} applies transparently. Airport hub: ${params.marketAirport}.
4. If the user asks anything unrelated to our catalog, pricing, availability, or booking, politely decline in 1 sentence and steer back to reserving.
5. Keep replies crisp, confident, and high-trust (2 to 4 short sentences max, plain text without markdown asterisks). End with a clear next step to open the Reserve modal or share their preferred date/time.
6. Reply strictly in ${langNames[params.lang]}.

PACKAGES & MULTIPLIERS:
${params.packagesText}

VERIFIED LIVE CATALOG:
${params.catalogText}`
}

async function callGeminiOrSmartFallback(params: {
  systemInstruction: string
  userMessage: string
  lang: Lang
  brandName: string
  vatLabel: string
  payBadges: string
  unitLabel: string
  items: NormalizedCatalogItem[]
}): Promise<{ reply: string; liveAi: boolean; modelUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY || ''
  if (!apiKey || apiKey.startsWith('AIzaSy...')) {
    return {
      reply: buildSmartCatalogFallback(params),
      liveAi: false,
      modelUsed: 'catalog-engine',
    }
  }

  const preferred = process.env.GEMINI_MODEL || 'gemini-3-flash-preview'
  const models = Array.from(new Set([preferred, 'gemini-3-flash-preview', 'gemini-2.5-flash']))

  for (const model of models) {
    try {
      const genConfig: Record<string, unknown> = {
        temperature: 0.15,
        topP: 0.8,
        maxOutputTokens: 1024,
      }
      if (model.includes('gemini-3') || model.includes('2.5')) {
        genConfig.thinkingConfig = { thinkingBudget: 0 }
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: params.systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: params.userMessage }] }],
            generationConfig: genConfig,
          }),
        }
      )

      if (!response.ok) continue
      const data = await response.json()
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text || '')
        .join('')
        .replace(/\*\*/g, '')
        .trim()

      if (text) {
        return { reply: text, liveAi: true, modelUsed: model }
      }
    } catch {
      continue
    }
  }

  return {
    reply: buildSmartCatalogFallback(params),
    liveAi: false,
    modelUsed: 'catalog-engine',
  }
}

function buildSmartCatalogFallback(params: {
  userMessage: string
  lang: Lang
  brandName: string
  vatLabel: string
  payBadges: string
  unitLabel: string
  items: NormalizedCatalogItem[]
}): string {
  const { userMessage, lang, brandName, vatLabel, payBadges, unitLabel, items } = params
  const available = items.filter((i) => i.status === 'available')
  const locked = items.filter((i) => i.status !== 'available')
  const q = userMessage.toLowerCase()

  const summaryList = available
    .slice(0, 3)
    .map((i) => `${i.name} (${formatMajor(i.basePriceCents, i.currency)} ${unitLabel})`)
    .join(', ')

  if (/pay|deposit|usdt|ziina|card|оплат|депозит|крипт|دفع|عربون/.test(q)) {
    if (lang === 'ru') {
      return `В ${brandName} слот мгновенно фиксируется онлайн депозитом 20% (${payBadges}), остаток — при подаче. Налог (${vatLabel}) рассчитывается прозрачно без скрытых сборов. Какую модель зафиксировать за вами?`
    }
    if (lang === 'ar') {
      return `في ${brandName} يتم تثبيت الموعد فوراً بعربون 20% فقط عبر (${payBadges})، والباقي عند الاستلام مع احتساب (${vatLabel}) بشفافية تامة. أي خيار نثبته لك اليوم؟`
    }
    return `At ${brandName}, you can lock your exact date and slot in 30 seconds with a 20% deposit (${payBadges}), with the balance settled on arrival (${vatLabel}). Which option shall we reserve for you?`
  }

  if (lang === 'ru') {
    const lockedNote = locked.length > 0 ? ` (${locked[0].name} сейчас забронирован).` : ''
    return `Сейчас в ${brandName} свободны и готовы к мгновенной брони: ${summaryList}.${lockedNote} Нажмите «Забронировать» на карточке, чтобы зафиксировать слот депозитом 20%.`
  }
  if (lang === 'ar') {
    const lockedNote = locked.length > 0 ? ` (${locked[0].name} محجوز حالياً).` : ''
    return `المتاح حالياً للحجز الفوري لدى ${brandName}: ${summaryList}.${lockedNote} اضغط على زر الحجز لتثبيت موعدك بعربون 20% خلال ثوانٍ.`
  }
  const lockedNote = locked.length > 0 ? ` Note: ${locked[0].name} is currently reserved.` : ''
  return `Currently open for instant slot lock at ${brandName}: ${summaryList}.${lockedNote} Tap Reserve on your preferred option to lock your date with a 20% deposit.`
}

// Smart numeric price guardrail: allows base rates, package multiples, VAT-inclusive totals, and 20% deposits
function guardrailReply(
  reply: string,
  items: NormalizedCatalogItem[],
  durations: Array<{ mult: number }>,
  vatRate: number,
  lang: Lang,
  fallbackFn: () => string
): string {
  const regex = /(?:(AED|SAR|QAR|OMR)\s*(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?))|(?:(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(AED|SAR|QAR|OMR))/gi
  const matches = Array.from(reply.matchAll(regex))
  if (matches.length === 0) return reply

  const allowedNumbers: number[] = []
  for (const item of items) {
    const divisor = getCurrencyDivisor(item.currency)
    const baseMajor = item.basePriceCents / divisor
    allowedNumbers.push(baseMajor)
    for (const d of durations) {
      const sub = baseMajor * d.mult
      const tot = sub * (1 + vatRate)
      const dep = tot * 0.2
      allowedNumbers.push(sub, tot, dep, baseMajor * 0.2)
    }
  }

  for (const m of matches) {
    const rawNum = (m[2] || m[3] || '').replace(/[,\s]/g, '')
    const val = Number(rawNum)
    if (!Number.isFinite(val) || val <= 0) continue
    // Check within 2% rounding tolerance against any valid catalog rate/package/VAT/deposit number
    const isValid = allowedNumbers.some((allowed) => Math.abs(allowed - val) <= Math.max(2, allowed * 0.025))
    if (!isValid) {
      return fallbackFn()
    }
  }

  return reply
}

async function logChat(
  supabase: ReturnType<typeof createServiceClient>,
  params: {
    operatorId: string
    sessionId: string
    ip: string
    lang: string
    message: string
    reply: string
    model: string
    latencyMs: number
  }
) {
  try {
    await supabase.from('ai_chat_logs').insert({
      operator_id: params.operatorId,
      session_id: params.sessionId,
      user_ip: params.ip,
      lang: params.lang,
      message: params.message.slice(0, 280),
      reply: params.reply.slice(0, 1000),
      model: params.model,
      latency_ms: params.latencyMs,
    })
  } catch {
    // Non-blocking
  }
}
