// ============================================================
// Meta WhatsApp Cloud API Service
// - Handles official Meta webhook signature check, message deduplication,
//   human handoff pause/resume, opt-out handling, and server-grounded replies.
// - Never sends real WhatsApp messages when Meta credentials are absent.
// ============================================================
import crypto from 'crypto'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import { detectHumanHandoff, getAuthoritativeQuote } from '@/lib/ai-rules'
import { getFallbackCatalog } from '@/lib/catalog-fallback'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

export const WHATSAPP_STATE_BLOB_PATH = 'state/whatsapp_sessions_v1.json'

export interface WhatsAppMessageEntry {
  id: string
  direction: 'inbound' | 'outbound'
  type: 'text' | 'audio'
  text: string
  status?: 'received' | 'sent' | 'pending_config' | 'failed'
  at: string
}

export interface WhatsAppConversation {
  phone: string
  customer_name: string
  lang: Lang
  ai_paused: boolean
  opted_out: boolean
  handoff_reason?: string | null
  intent?: {
    niche?: NicheId
    market?: MarketId
    date?: string
    time?: string
    guests?: string
    budget?: string
  }
  messages: WhatsAppMessageEntry[]
  updated_at: string
}

export interface WhatsAppState {
  ai_enabled: boolean
  daily_message_limit: number
  daily_messages_sent: number
  daily_date: string
  processed_wamid_ids: string[]
  conversations: Record<string, WhatsAppConversation>
}

let memoryWaState: WhatsAppState | null = null

export function isWhatsAppCloudConfigured(): boolean {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim()
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  return Boolean(token && phoneId)
}

export function verifyWhatsAppSignature(rawBody: string, headerSig: string): boolean {
  const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim()
  if (!appSecret) return true // Optional in isolated local mock mode; enforced whenever WHATSAPP_APP_SECRET is set
  if (!headerSig || !headerSig.startsWith('sha256=')) return false
  const expected =
    'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex')
  try {
    const a = Buffer.from(expected, 'utf8')
    const b = Buffer.from(headerSig.trim(), 'utf8')
    return a.length === b.length && crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export async function getWhatsAppState(): Promise<WhatsAppState> {
  const today = new Date().toISOString().slice(0, 10)
  const stored = isBlobConfigured()
    ? await readBlobJson<WhatsAppState>(WHATSAPP_STATE_BLOB_PATH)
    : memoryWaState

  if (stored) {
    const resetCounter = stored.daily_date !== today
    const normalized: WhatsAppState = {
      ai_enabled: stored.ai_enabled !== false,
      daily_message_limit: Math.max(10, Number(stored.daily_message_limit || 500)),
      daily_messages_sent: resetCounter ? 0 : Number(stored.daily_messages_sent || 0),
      daily_date: today,
      processed_wamid_ids: Array.isArray(stored.processed_wamid_ids)
        ? stored.processed_wamid_ids
        : [],
      conversations: stored.conversations || {},
    }
    memoryWaState = normalized
    return normalized
  }

  const fresh: WhatsAppState = {
    ai_enabled: true,
    daily_message_limit: 500,
    daily_messages_sent: 0,
    daily_date: today,
    processed_wamid_ids: [],
    conversations: {},
  }
  memoryWaState = fresh
  return fresh
}

export async function saveWhatsAppState(state: WhatsAppState): Promise<void> {
  const capped: WhatsAppState = {
    ...state,
    processed_wamid_ids: state.processed_wamid_ids.slice(0, 500),
  }
  memoryWaState = capped
  if (isBlobConfigured()) {
    await writeBlobJson(WHATSAPP_STATE_BLOB_PATH, capped)
  }
}

function detectMessageLang(text: string): Lang {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar'
  if (/[А-Яа-яЁё]/.test(text)) return 'ru'
  return 'en'
}

function detectNicheFromText(text: string): NicheId {
  const l = text.toLowerCase()
  if (/villa|penthouse|stay|вилла|пентхаус|فيلا|شاليه/.test(l)) return 'stays'
  if (/ferrari|lambo|lamborghini|cullinan|supercar|феррари|ламбор|суперкар|فيراري|لامبور/.test(l))
    return 'rental'
  if (/chauffeur|driver|airport|maybach|водитель|аэропорт|майбах|سائق|مطار|مايباخ/.test(l))
    return 'chauffeur'
  return 'yacht'
}

async function sendMetaWhatsAppReply(
  toPhone: string,
  replyText: string
): Promise<'sent' | 'pending_config' | 'failed'> {
  if (!isWhatsAppCloudConfigured()) return 'pending_config'
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim()
  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim()
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toPhone.replace(/\D/g, ''),
        type: 'text',
        text: { body: replyText },
      }),
    })
    return res.ok ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}

export async function processInboundWhatsAppMessage(params: {
  wamid: string
  fromPhone: string
  customerName: string
  msgType: 'text' | 'audio'
  textBody: string
  origin: string
  defaultMarket?: MarketId
  defaultNiche?: NicheId
}): Promise<{
  duplicate?: boolean
  paused?: boolean
  optedOut?: boolean
  replyText?: string
  deliveryStatus?: string
}> {
  const state = await getWhatsAppState()

  // Duplicate incoming message protection
  if (params.wamid && state.processed_wamid_ids.includes(params.wamid)) {
    return { duplicate: true }
  }

  const phoneKey = params.fromPhone.replace(/\D/g, '')
  const existingConv: WhatsAppConversation = state.conversations[phoneKey] || {
    phone: params.fromPhone,
    customer_name: params.customerName || 'Guest',
    lang: detectMessageLang(params.textBody),
    ai_paused: false,
    opted_out: false,
    intent: {},
    messages: [],
    updated_at: new Date().toISOString(),
  }

  const lang = params.textBody.trim() ? detectMessageLang(params.textBody) : existingConv.lang
  const nowIso = new Date().toISOString()

  const inboundEntry: WhatsAppMessageEntry = {
    id: params.wamid || `in_${Date.now()}`,
    direction: 'inbound',
    type: params.msgType,
    text: params.textBody,
    status: 'received',
    at: nowIso,
  }

  const nextConv: WhatsAppConversation = {
    ...existingConv,
    lang,
    customer_name: params.customerName || existingConv.customer_name,
    messages: [...existingConv.messages, inboundEntry].slice(-40),
    updated_at: nowIso,
  }

  state.processed_wamid_ids = params.wamid
    ? [params.wamid, ...state.processed_wamid_ids]
    : state.processed_wamid_ids

  // Opt-out handling
  if (/^\s*(stop|unsubscribe|стоп|отписка|إيقاف)\s*$/i.test(params.textBody)) {
    nextConv.opted_out = true
    nextConv.ai_paused = true
    state.conversations[phoneKey] = nextConv
    await saveWhatsAppState(state)
    return { optedOut: true, paused: true }
  }

  if (!state.ai_enabled || nextConv.ai_paused || nextConv.opted_out) {
    state.conversations[phoneKey] = nextConv
    await saveWhatsAppState(state)
    return { paused: true }
  }

  if (state.daily_messages_sent >= state.daily_message_limit) {
    state.conversations[phoneKey] = nextConv
    await saveWhatsAppState(state)
    return { paused: true }
  }

  // Human handoff check
  const handoff = detectHumanHandoff(params.textBody, lang)
  if (handoff.shouldHandoff && handoff.message) {
    nextConv.ai_paused = true
    nextConv.handoff_reason = handoff.reason || 'manager_requested'
    const deliveryStatus = await sendMetaWhatsAppReply(params.fromPhone, handoff.message)
    nextConv.messages.push({
      id: `out_${Date.now()}`,
      direction: 'outbound',
      type: 'text',
      text: handoff.message,
      status: deliveryStatus,
      at: new Date().toISOString(),
    })
    state.daily_messages_sent += 1
    state.conversations[phoneKey] = nextConv
    await saveWhatsAppState(state)
    return { paused: true, replyText: handoff.message, deliveryStatus }
  }

  // Extract simple date/time/guest/niche intent & respond from authoritative server pricing
  const niche = detectNicheFromText(params.textBody) || params.defaultNiche || 'yacht'
  const market = params.defaultMarket || 'dubai'
  const quote = getAuthoritativeQuote({ niche, market, lang })
  const catalog = getFallbackCatalog(niche, market)
  const bookingUrl = `${params.origin}/${niche}?market=${market}&lang=${lang}`

  const replyText =
    params.msgType === 'audio' && !params.textBody.trim()
      ? lang === 'ru'
        ? `Здравствуйте, ${nextConv.customer_name}! Мы получили ваше голосовое сообщение. По направлению ${quote.niche.defaultBrand} (${catalog.market.city[lang]}): ${quote.item.name} — итог с НДС ${quote.calc.formatted.total}, депозит 20%: ${quote.calc.formatted.deposit}. Напишите дату или выберите слот: ${bookingUrl}`
        : lang === 'ar'
        ? `مرحباً ${nextConv.customer_name}! استلمنا رسالتك الصوتية. بخصوص ${quote.item.name} في ${catalog.market.city[lang]}: الإجمالي شامل الضريبة ${quote.calc.formatted.total} والعربون 20%: ${quote.calc.formatted.deposit}. أرسل التاريخ المطلوب أو احجز هنا: ${bookingUrl}`
        : `Hello ${nextConv.customer_name}! We received your voice note. For ${quote.item.name} in ${catalog.market.city[lang]}: total incl. tax is ${quote.calc.formatted.total} (20% deposit: ${quote.calc.formatted.deposit}). Share your date/time or reserve here: ${bookingUrl}`
      : lang === 'ru'
      ? `Здравствуйте, ${nextConv.customer_name}! Доступно в ${catalog.market.city[lang]}: ${quote.item.name} (${quote.duration.label.ru}). Итог с НДС: ${quote.calc.formatted.total} | Депозит 20%: ${quote.calc.formatted.deposit}. Укажите дату, время и кол-во гостей или закрепите слот: ${bookingUrl}`
      : lang === 'ar'
      ? `مرحباً ${nextConv.customer_name}! المتاح في ${catalog.market.city[lang]}: ${quote.item.name} (${quote.duration.label.ar}). الإجمالي شامل الضريبة: ${quote.calc.formatted.total} | العربون 20%: ${quote.calc.formatted.deposit}. أرسل التاريخ والوقت وعدد الضيوف أو ثبّت موعدك: ${bookingUrl}`
      : `Hello ${nextConv.customer_name}! Available in ${catalog.market.city[lang]}: ${quote.item.name} (${quote.duration.label.en}). Total incl. tax: ${quote.calc.formatted.total} | 20% deposit lock: ${quote.calc.formatted.deposit}. Reply with your date, time & guest count or lock your slot: ${bookingUrl}`

  const deliveryStatus = await sendMetaWhatsAppReply(params.fromPhone, replyText)
  nextConv.messages.push({
    id: `out_${Date.now()}`,
    direction: 'outbound',
    type: 'text',
    text: replyText,
    status: deliveryStatus,
    at: new Date().toISOString(),
  })
  state.daily_messages_sent += 1
  state.conversations[phoneKey] = nextConv
  await saveWhatsAppState(state)

  return { replyText, deliveryStatus }
}
