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
import { recordServerChatTokens } from '@/lib/instance-config'
import { detectHumanHandoff } from '@/lib/ai-rules'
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
      allowedUpsells,
      customRules,
      history = [],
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

    // 1b. Authoritative Human Handoff check (manager request, payment dispute, exception)
    const handoff = detectHumanHandoff(message, lang)
    if (handoff.shouldHandoff && handoff.message) {
      return NextResponse.json({
        success: true,
        data: { reply: handoff.message, liveAi: false, handoff: true, reason: handoff.reason },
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
      allowedUpsells,
      customRules,
      lang,
      niche,
    })

    const { reply: rawReply, liveAi, modelUsed } = await callGeminiOrSmartFallback({
      systemInstruction,
      userMessage: message,
      history,
      lang,
      brandName: resolvedBrand,
      vatLabel,
      vatRate,
      payBadges,
      unitLabel,
      marketAirport,
      marketCity,
      durations,
      items: catalogItems,
    })

    const guardedReply = liveAi
      ? guardrailReply(rawReply, catalogItems, durations, vatRate, lang, () =>
          buildSmartCatalogFallback({
            userMessage: message,
            lang,
            brandName: resolvedBrand,
            vatLabel,
            vatRate,
            payBadges,
            unitLabel,
            marketAirport,
            marketCity,
            durations,
            items: catalogItems,
          })
        )
      : rawReply

    await recordServerChatTokens(Math.max(30, Math.ceil((message.length + guardedReply.length) / 3.5)))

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
  allowedUpsells?: string
  customRules?: string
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
${params.catalogText}${params.allowedUpsells ? `\n\nAPPROVED ADD-ONS (OFFER ONLY THESE, NEVER OFFER UNLISTED/DISABLED SERVICES):\n${params.allowedUpsells}` : ''}${params.customRules ? `\n\nBROKER STRICT POLICIES:\n${params.customRules}` : ''}`
}

async function callGeminiOrSmartFallback(params: {
  systemInstruction: string
  userMessage: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
  lang: Lang
  brandName: string
  vatLabel: string
  vatRate: number
  payBadges: string
  unitLabel: string
  marketAirport: string
  marketCity: string
  durations: Array<{ value: string; label: Record<Lang, string>; mult: number }>
  items: NormalizedCatalogItem[]
}): Promise<{ reply: string; liveAi: boolean; modelUsed: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey || apiKey.startsWith('AIzaSy...')) {
    console.warn('GEMINI_API_KEY missing or placeholder — using smart catalog engine')
    return {
      reply: buildSmartCatalogFallback(params),
      liveAi: false,
      modelUsed: 'catalog-engine',
    }
  }

  const preferred = (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim()
  const models = Array.from(
    new Set([preferred, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3-flash-preview'])
  )

  const contents = [
    ...params.history.slice(-8).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.text }],
    })),
    { role: 'user', parts: [{ text: params.userMessage }] },
  ]

  for (const model of models) {
    // Gemini 3 uses thinkingLevel ('minimal'|'low'); Gemini 2.5 uses thinkingBudget (0).
    // If a model rejects thinkingConfig with HTTP 400, retry once cleanly without it.
    const configs: Array<Record<string, unknown>> = []
    if (model.includes('gemini-3')) {
      configs.push({
        temperature: 0.2,
        topP: 0.85,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingLevel: 'minimal' },
      })
      configs.push({
        temperature: 0.2,
        topP: 0.85,
        maxOutputTokens: 1024,
      })
    } else if (model.includes('2.5')) {
      configs.push({
        temperature: 0.2,
        topP: 0.85,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 },
      })
      configs.push({
        temperature: 0.2,
        topP: 0.85,
        maxOutputTokens: 1024,
      })
    } else {
      configs.push({
        temperature: 0.2,
        topP: 0.85,
        maxOutputTokens: 1024,
      })
    }

    for (const genConfig of configs) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: params.systemInstruction }] },
              contents,
              generationConfig: genConfig,
            }),
          }
        )

        if (!response.ok) {
          const errText = await response.text().catch(() => '')
          console.error(`Gemini API error (${model}, ${response.status}):`, errText.slice(0, 300))
          // Only retry next config on 400; otherwise move to next model
          if (response.status === 400) continue
          break
        }

        const data = await response.json()
        const text = data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p?.text || '')
          .join('')
          .replace(/\*\*/g, '')
          .trim()

        if (text) {
          return { reply: text, liveAi: true, modelUsed: model }
        }
        console.warn(`Gemini API empty candidate (${model}):`, JSON.stringify(data).slice(0, 240))
      } catch (err) {
        console.error(`Gemini fetch exception (${model}):`, err)
        break
      }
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
  vatRate: number
  payBadges: string
  unitLabel: string
  marketAirport: string
  marketCity: string
  durations: Array<{ value: string; label: Record<Lang, string>; mult: number }>
  items: NormalizedCatalogItem[]
}): string {
  const {
    userMessage,
    lang,
    brandName,
    vatLabel,
    vatRate,
    payBadges,
    unitLabel,
    marketAirport,
    marketCity,
    durations,
    items,
  } = params
  const available = items.filter((i) => i.status === 'available')
  const locked = items.filter((i) => i.status !== 'available')
  const q = userMessage.toLowerCase().trim()

  const summaryList = available
    .slice(0, 3)
    .map((i) => `${i.name} (${formatMajor(i.basePriceCents, i.currency)} ${unitLabel})`)
    .join(', ')

  // 1. Greeting (Unicode-safe for Arabic & Cyrillic)
  if (/^(hi|hello|hey|salom|assalom|privet|здравствуй(те)?|привет|مرحبا|مرحباً|السلام(\s+عليكم)?|اهلا|أهلا)([!.\s?]*)$/iu.test(q)) {
    if (lang === 'ru') {
      return `Здравствуйте! Добро пожаловать в ${brandName} (${marketCity}). Сейчас свободны ${available.length} варианта — могу сразу посчитать цену, проверить цвета и наличие или объяснить оплату депозитом 20%. Какая модель вас интересует?`
    }
    if (lang === 'ar') {
      return `مرحباً بك في ${brandName} (${marketCity})! لدينا ${available.length} خيارات متاحة الآن. أستطيع حساب السعر بدقة، فحص الألوان والتوفر، أو توضيح طريقة الحجز بعربون 20%. أي خيار تفضل؟`
    }
    return `Welcome to ${brandName} (${marketCity})! We have ${available.length} options available right now. I can calculate exact pricing, check live colors/units, or walk you through the 20% deposit lock. Which model interests you?`
  }

  // 2. Match a specific model mentioned in the question
  const matchedItem = items.find((item) => {
    const tokens = item.name
      .toLowerCase()
      .split(/[\s\-/]+/)
      .filter((tok) => tok.length >= 3 && !/^(ft|vip|br|the|and|new|for)$/i.test(tok))
    return tokens.some((tok) => q.includes(tok))
  })

  // Extract requested duration count if user wrote e.g. "4 hours", "3 days", "2 часа"
  const numMatch = q.match(/\b(\d{1,2})\s*(hour|hours|hr|hrs|day|days|night|nights|час|часа|часов|день|дня|дней|ноч|ساعة|ساعات|يوم|أيام|ليلة|ليال)/i)
  const qty = numMatch ? Math.min(30, Math.max(1, Number(numMatch[1]))) : 0

  if (matchedItem) {
    const divisor = getCurrencyDivisor(matchedItem.currency)
    const baseMajor = matchedItem.basePriceCents / divisor
    const statusText =
      matchedItem.status === 'available'
        ? lang === 'ru'
          ? `свободен (${matchedItem.unitsAvailable})`
          : lang === 'ar'
          ? `متاح الآن (${matchedItem.unitsAvailable})`
          : `AVAILABLE NOW (${matchedItem.unitsAvailable} open)`
        : lang === 'ru'
        ? `занят${matchedItem.nextFree ? ` (освободится: ${matchedItem.nextFree})` : ''}`
        : lang === 'ar'
        ? `محجوز حالياً${matchedItem.nextFree ? ` (المتاح التالي: ${matchedItem.nextFree})` : ''}`
        : `CURRENTLY BOOKED${matchedItem.nextFree ? ` (next free: ${matchedItem.nextFree})` : ''}`

    const varInfo = matchedItem.variantsSummary ? ` ${lang === 'ru' ? 'Варианты' : lang === 'ar' ? 'الخيارات' : 'Options'}: ${matchedItem.variantsSummary}.` : ''

    if (qty > 0) {
      const subtotal = Math.round(baseMajor * qty)
      const total = Math.round(subtotal * (1 + vatRate))
      const deposit = Math.round(total * 0.2)
      if (lang === 'ru') {
        return `${matchedItem.name}: статус — ${statusText}. На ${qty} (${unitLabel}): ${subtotal.toLocaleString('en-US')} ${matchedItem.currency}, с ${vatLabel} — ${total.toLocaleString('en-US')} ${matchedItem.currency}. Депозит 20% для фиксации слота: ${deposit.toLocaleString('en-US')} ${matchedItem.currency}.${varInfo}`
      }
      if (lang === 'ar') {
        return `${matchedItem.name}: الحالة — ${statusText}. لـ ${qty} (${unitLabel}): المجموع ${subtotal.toLocaleString('en-US')} ${matchedItem.currency}، ومع ${vatLabel}: ${total.toLocaleString('en-US')} ${matchedItem.currency}. العربون 20%: ${deposit.toLocaleString('en-US')} ${matchedItem.currency}.${varInfo}`
      }
      return `${matchedItem.name} is ${statusText}. For ${qty} (${unitLabel}): ${subtotal.toLocaleString('en-US')} ${matchedItem.currency} subtotal, ${total.toLocaleString('en-US')} ${matchedItem.currency} total (${vatLabel}), 20% deposit to lock: ${deposit.toLocaleString('en-US')} ${matchedItem.currency}.${varInfo}`
    }

    const alt =
      matchedItem.status !== 'available' && available[0]
        ? lang === 'ru'
          ? ` Ближайшая свободная альтернатива: ${available[0].name} (${formatMajor(available[0].basePriceCents, available[0].currency)} ${unitLabel}).`
          : lang === 'ar'
          ? ` البديل المتاح حالياً: ${available[0].name} (${formatMajor(available[0].basePriceCents, available[0].currency)} ${unitLabel}).`
          : ` Available alternative: ${available[0].name} (${formatMajor(available[0].basePriceCents, available[0].currency)} ${unitLabel}).`
        : ''

    if (lang === 'ru') {
      return `${matchedItem.name} — ${formatMajor(matchedItem.basePriceCents, matchedItem.currency)} ${unitLabel}, статус: ${statusText}. ${matchedItem.specs}.${varInfo}${alt}`
    }
    if (lang === 'ar') {
      return `${matchedItem.name} — ${formatMajor(matchedItem.basePriceCents, matchedItem.currency)} ${unitLabel}، الحالة: ${statusText}. ${matchedItem.specs}.${varInfo}${alt}`
    }
    return `${matchedItem.name} is ${formatMajor(matchedItem.basePriceCents, matchedItem.currency)} ${unitLabel} (${statusText}). ${matchedItem.specs}.${varInfo}${alt}`
  }

  // 3. Payment / deposit / crypto / VAT
  if (/pay|deposit|usdt|crypto|ziina|card|stripe|vat|tax|оплат|депозит|крипт|налог|карт|دفع|عربون|ضريبة|بطاقة/.test(q)) {
    if (lang === 'ru') {
      return `В ${brandName} слот фиксируется онлайн депозитом 20% (${payBadges}), остаток — при подаче. Налог (${vatLabel}) рассчитывается прозрачно без скрытых сборов. Какую модель зафиксировать за вами?`
    }
    if (lang === 'ar') {
      return `في ${brandName} يتم تثبيت الموعد فوراً بعربون 20% فقط عبر (${payBadges})، والباقي عند الاستلام مع احتساب (${vatLabel}) بشفافية تامة. أي خيار نثبته لك اليوم؟`
    }
    return `At ${brandName}, you lock your exact date and slot with a 20% deposit (${payBadges}), with the balance settled on arrival (${vatLabel}). Which option shall we reserve for you?`
  }

  // 4. Colors / variants inquiry without naming a specific model
  if (/colou?r|black|white|red|yellow|gold|blue|silver|цвет|черн|бел|красн|желт|لون|أسود|أبيض|أحمر/.test(q)) {
    const colorLines = items
      .filter((i) => i.variantsSummary)
      .slice(0, 3)
      .map((i) => `${i.name}: ${i.variantsSummary}`)
      .join(' | ')
    if (colorLines) {
      if (lang === 'ru') return `Актуальные цвета/варианты: ${colorLines}. Какой цвет зафиксировать?`
      if (lang === 'ar') return `الألوان والخيارات المتوفرة حالياً: ${colorLines}. أي خيار تفضل؟`
      return `Live colors/units right now: ${colorLines}. Which option would you like to hold?`
    }
  }

  // 5. Cheapest / lowest price / budget
  if (/cheap|lowest|budget|start|price|how much|cost|дешев|миним|бюджет|цен|сколько|стои|أرخص|سعر|كم|تكلفة/.test(q)) {
    const sorted = [...items].sort((a, b) => a.basePriceCents - b.basePriceCents)
    const min = sorted[0]
    const max = sorted[sorted.length - 1]
    if (lang === 'ru') {
      return `Цены в ${brandName} начинаются от ${formatMajor(min.basePriceCents, min.currency)} ${unitLabel} (${min.name}) и доходят до ${formatMajor(max.basePriceCents, max.currency)} ${unitLabel} (${max.name}). Налог: ${vatLabel}. На какую дату и длительность посчитать?`
    }
    if (lang === 'ar') {
      return `الأسعار في ${brandName} تبدأ من ${formatMajor(min.basePriceCents, min.currency)} ${unitLabel} (${min.name}) وحتى ${formatMajor(max.basePriceCents, max.currency)} ${unitLabel} (${max.name})، (${vatLabel}). لأي موعد ومدة ترغب بالحساب؟`
    }
    return `Rates at ${brandName} start from ${formatMajor(min.basePriceCents, min.currency)} ${unitLabel} (${min.name}) up to ${formatMajor(max.basePriceCents, max.currency)} ${unitLabel} (${max.name}), plus ${vatLabel}. Share your date and duration for an exact total.`
  }

  // 6. Location / airport / pickup
  if (/airport|location|where|pickup|meet|city|аэропорт|где|подач|город|трансфер|مطار|موقع|أين|استلام/.test(q)) {
    if (lang === 'ru') {
      return `Мы работаем в ${marketCity} с прямой подачей и встречей в ${marketAirport}. Выберите модель и укажите время прилёта или адрес в форме брони.`
    }
    if (lang === 'ar') {
      return `نخدم ${marketCity} مع التوصيل المباشر والاستقبال من مطار ${marketAirport}. اختر الموديل وأضف موعدك في نموذج الحجز.`
    }
    return `We operate across ${marketCity} with direct handover and meet-and-greet at ${marketAirport}. Pick your model and add your preferred time in the Reserve modal.`
  }

  // 7. Packages / duration discounts
  if (/package|duration|discount|deal|hour|day|пакет|скидк|час|сутки|день|باقة|خصم|ساعات|أيام/.test(q)) {
    const pkgList = durations.map((d) => `${d.label[lang] || d.label.en}`).join(', ')
    if (lang === 'ru') {
      return `Доступные пакеты в ${brandName}: ${pkgList}. Налог: ${vatLabel}. Назовите модель и нужный пакет — я сразу посчитаю точную сумму.`
    }
    if (lang === 'ar') {
      return `الباقات المتاحة في ${brandName}: ${pkgList} (${vatLabel}). أخبرني باسم الموديل والباقة لأحسب لك المبلغ فوراً.`
    }
    return `Available packages at ${brandName}: ${pkgList} (${vatLabel}). Tell me which model and package you want and I will calculate the exact total.`
  }

  // 8. Default live availability summary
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
    // Also allow straightforward integer hour/day multiples (e.g. 2h, 3h, 5d) with VAT and 20% deposit
    for (let qty = 1; qty <= 14; qty++) {
      const sub = baseMajor * qty
      const tot = sub * (1 + vatRate)
      allowedNumbers.push(sub, tot, tot * 0.2)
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
