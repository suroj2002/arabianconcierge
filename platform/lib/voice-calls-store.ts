// ============================================================
// Omnichannel AI Voice Calls & Sales Rejection Analytics Store
// - API-Ready Contract: matches schema_v5_ai_sales.sql & Vapi/Retell webhooks 1:1
// - Persists globally in private Dubai Vercel Blob (state/voice_calls_v1.json)
//   so live browser voice sessions, 15s callback requests, and future Vapi/Twilio
//   phone calls populate the exact same /admin charts & audio player with ZERO UI rework.
// ============================================================
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import type { Lang } from '@/lib/types/database'

export type CallDirection = 'inbound' | 'outbound_callback' | 'web_voice'
export type CallOutcome = 'purchased' | 'rejected' | 'thinking' | 'callback_queued'
export type RejectionReasonCode =
  | 'price_high'
  | 'security_deposit'
  | 'date_unavailable'
  | 'booked_elsewhere'
  | 'just_browsing'

export interface TranscriptTurn {
  speaker: 'ai' | 'client'
  text: string
  time: string
}

export interface VoiceCallRecord {
  id: string
  customer_name: string
  customer_phone: string
  item_name: string
  lang: Lang
  direction: CallDirection
  outcome: CallOutcome
  rejection_reason: RejectionReasonCode | null
  duration_sec: number
  deposit_cents: number
  total_cents: number
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  recording_url: string | null
  ai_summary: string
  transcript: TranscriptTurn[]
  created_at: string
  is_sample?: boolean
}

export interface CallAnalyticsSummary {
  totalCalls: number
  purchasedCount: number
  rejectedCount: number
  thinkingCount: number
  conversionRatePct: number
  capturedDepositCents: number
  capturedRevenueCents: number
  currency: string
  funnel: {
    contacted: number
    engaged: number
    paymentLinkSent: number
    purchased: number
  }
  rejectionBreakdown: Array<{
    reason: RejectionReasonCode
    count: number
    pct: number
  }>
  dailySeries: Array<{
    dayLabel: string
    calls: number
    purchased: number
    rejected: number
  }>
}

const CALLS_BLOB_PATH = 'state/voice_calls_v1.json'
let memoryCalls: VoiceCallRecord[] | null = null

export function getSeedVoiceCalls(): VoiceCallRecord[] {
  const now = Date.now()
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString()

  return [
    {
      id: 'vc-901a',
      customer_name: 'Khalid Al-Maktoum',
      customer_phone: '+971504829104',
      item_name: 'Majesty 85ft Superyacht',
      lang: 'ar',
      direction: 'outbound_callback',
      outcome: 'purchased',
      rejection_reason: null,
      duration_sec: 142,
      deposit_cents: 133056,
      total_cents: 665280,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Client left callback number for Friday 17:00 sunset charter (16 guests). AI confirmed live flybridge availability, explained 5% VAT & 20% deposit lock, and sent payment link to WhatsApp. Deposit paid in 4 minutes.',
      transcript: [
        {
          speaker: 'ai',
          time: '00:02',
          text: 'مرحباً أستاذ خالد، معك المساعد التنفيذي لليخوت الفاخرة في دبي مارينا. طلبت اتصالاً فورياً بخصوص يخت ماجستي 85 قدم، كيف أقدر أخدمك اليوم؟',
        },
        {
          speaker: 'client',
          time: '00:14',
          text: 'أهلاً، نعم أحتاج اليخت يوم الجمعة الساعة 5 العصر لمدة 4 ساعات لـ 16 ضيف. هل هو متاح فعلاً؟',
        },
        {
          speaker: 'ai',
          time: '00:25',
          text: 'نعم، يخت ماجستي 85 قدم متاح يوم الجمعة الساعة 17:00 مع طاقم 5 نجوم وجاكوزي. باقة 4 ساعات مع خصم 10% هي 6,336 درهم، ومع ضريبة 5% الإجمالي 6,653 درهم.',
        },
        {
          speaker: 'client',
          time: '00:44',
          text: 'ممتاز، كيف نثبت الحجز الآن قبل ما يروح الموعد؟',
        },
        {
          speaker: 'ai',
          time: '00:51',
          text: 'أرسلت لك الآن على واتساب رابط تثبيت الموعد بعربون 20% فقط (1,331 درهم) والباقي عند الصعود. بمجرد الدفع يقفل الموعد باسمك رسمياً.',
        },
      ],
      created_at: hoursAgo(2.2),
      is_sample: true,
    },
    {
      id: 'vc-902b',
      customer_name: 'Dmitry Volkov',
      customer_phone: '+971589120445',
      item_name: 'Lamborghini Huracán EVO Spyder',
      lang: 'ru',
      direction: 'inbound',
      outcome: 'purchased',
      rejection_reason: null,
      duration_sec: 168,
      deposit_cents: 185409,
      total_cents: 927045,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Asked for Black Huracán EVO for 3-day weekend. AI noted Nero Black was booked, immediately offered Rosso Red with 30-min Downtown hotel delivery (-10% weekend package). Client accepted and locked 20% deposit.',
      transcript: [
        {
          speaker: 'client',
          time: '00:03',
          text: 'Алло, хочу взять чёрный Huracan EVO Spyder на три дня с доставкой в Address Downtown.',
        },
        {
          speaker: 'ai',
          time: '00:11',
          text: 'Здравствуйте, Дмитрий! Чёрный Huracán сейчас забронирован, но ярко-красный Rosso Red и жёлтый Giallo свободны прямо сейчас и готовы к подаче за 30 минут.',
        },
        {
          speaker: 'client',
          time: '00:24',
          text: 'Красный даже лучше! Сколько выйдет на 3 дня со всеми налогами и какой депозит для брони?',
        },
        {
          speaker: 'ai',
          time: '00:32',
          text: 'Пакет на 3 дня со скидкой 10% и НДС 5% составляет 9,270 AED, КАСКО и 250 км в сутки уже включены. Для мгновенной фиксации авто сейчас — только 20% (1,854 AED). Отправляю ссылку вам в WhatsApp?',
        },
        {
          speaker: 'client',
          time: '00:50',
          text: 'Да, кидай в WhatsApp, сейчас оплачу через USDT.',
        },
      ],
      created_at: hoursAgo(5.5),
      is_sample: true,
    },
    {
      id: 'vc-903c',
      customer_name: 'James Thornton',
      customer_phone: '+447700900412',
      item_name: 'Sunseeker 100ft Royal',
      lang: 'en',
      direction: 'outbound_callback',
      outcome: 'rejected',
      rejection_reason: 'price_high',
      duration_sec: 115,
      deposit_cents: 0,
      total_cents: 1201200,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Client wanted 100ft superyacht for 4 hours under 5,000 AED total budget. Declined Azimut 68ft alternative as well — budget mismatch (Price too high).',
      transcript: [
        {
          speaker: 'ai',
          time: '00:02',
          text: 'Hello James, calling from the VIP Yacht Desk in Dubai regarding your inquiry on the Sunseeker 100ft Royal. Which date are we looking at?',
        },
        {
          speaker: 'client',
          time: '00:12',
          text: 'Hi, looking at Saturday afternoon for 4 hours, my budget is around 4,500 AED all-in.',
        },
        {
          speaker: 'ai',
          time: '00:20',
          text: 'The Sunseeker 100ft is 10,296 AED plus VAT for 4 hours, so to match your 4,500 AED budget I recommend our Azimut 68ft Italian Flybridge at 4,500 AED plus 5% VAT for 4 hours.',
        },
        {
          speaker: 'client',
          time: '00:37',
          text: 'Ah, I really wanted a 100-footer for that price. That is above what we want to spend right now, thanks anyway.',
        },
      ],
      created_at: hoursAgo(9.0),
      is_sample: true,
    },
    {
      id: 'vc-904d',
      customer_name: 'Artem Sokolov',
      customer_phone: '+79265518820',
      item_name: 'Ferrari F8 Tributo Spider',
      lang: 'ru',
      direction: 'web_voice',
      outcome: 'rejected',
      rejection_reason: 'security_deposit',
      duration_sec: 98,
      deposit_cents: 0,
      total_cents: 378000,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Liked daily rental rate (3,600 AED/day), but refused refundable security hold / insurance terms for sport driving. Marked rejected: security_deposit.',
      transcript: [
        {
          speaker: 'client',
          time: '00:04',
          text: 'Подскажите, Ferrari F8 на завтра свободна? Без страхового залога отдаёте?',
        },
        {
          speaker: 'ai',
          time: '00:12',
          text: 'Rosso Corsa Red свободна на завтра за 3,600 AED в сутки плюс 5% НДС. Бронь слота — депозит 20% онлайн, при подаче действует стандартные условия договора и страховки оператора.',
        },
        {
          speaker: 'client',
          time: '00:29',
          text: 'Понял, нет, я ищу вариант вообще без депозитов и залогов, спасибо.',
        },
      ],
      created_at: hoursAgo(18.5),
      is_sample: true,
    },
    {
      id: 'vc-905e',
      customer_name: 'Tariq Al-Qahtani',
      customer_phone: '+966554109822',
      item_name: 'Rolls-Royce Cullinan Black Badge',
      lang: 'ar',
      direction: 'inbound',
      outcome: 'purchased',
      rejection_reason: null,
      duration_sec: 134,
      deposit_cents: 247779,
      total_cents: 1238895,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Arriving at DXB VIP Terminal tomorrow at 21:30. AI arranged 3-day Obsidian Black Cullinan delivery directly to terminal arrival gate and closed 20% deposit.',
      transcript: [
        {
          speaker: 'client',
          time: '00:03',
          text: 'السلام عليكم، واصل مطار دبي غداً الساعة 9:30 بالليل، أحتاج رولز رويس كولينان أسود لمدة 3 أيام عند بوابة المطار.',
        },
        {
          speaker: 'ai',
          time: '00:15',
          text: 'وعليكم السلام ورحمة الله! نسخة Black Badge باللون الأسود متاحة غداً مع تسليم فوري في مطار DXB. باقة 3 أيام بخصم 10% شاملة الضريبة 12,389 درهم، وتثبيت الحجز الآن بعربون 20% فقط.',
        },
        {
          speaker: 'client',
          time: '00:32',
          text: 'ممتاز أرسل الرابط على نفس الرقم وأثبت الحجز الآن.',
        },
      ],
      created_at: hoursAgo(27.0),
      is_sample: true,
    },
    {
      id: 'vc-906f',
      customer_name: 'Sophie Laurent',
      customer_phone: '+971527731900',
      item_name: 'Riva 56ft Rivale Open',
      lang: 'en',
      direction: 'outbound_callback',
      outcome: 'rejected',
      rejection_reason: 'date_unavailable',
      duration_sec: 84,
      deposit_cents: 0,
      total_cents: 222600,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Specifically wanted Mahogany Classic edition Riva 56ft at 18:00 today (already booked); declined Shark Grey edition and postponed to next week.',
      transcript: [
        {
          speaker: 'ai',
          time: '00:02',
          text: 'Hi Sophie, calling back regarding the Riva 56ft Rivale Open for this evening.',
        },
        {
          speaker: 'client',
          time: '00:09',
          text: 'Yes! Is the Mahogany wood edition free at 6 PM today for an anniversary shoot?',
        },
        {
          speaker: 'ai',
          time: '00:16',
          text: 'The Mahogany Classic hull is booked at 6 PM today, while our Shark Grey Riva 56ft is open at 6 PM, or Mahogany Classic opens tomorrow at 5 PM.',
        },
        {
          speaker: 'client',
          time: '00:28',
          text: 'We specifically needed the mahogany wood deck tonight for photos, so we will pass for today.',
        },
      ],
      created_at: hoursAgo(34.0),
      is_sample: true,
    },
    {
      id: 'vc-907g',
      customer_name: 'Omar Farooq',
      customer_phone: '+971553019281',
      item_name: 'Azimut 68ft Italian Flybridge',
      lang: 'en',
      direction: 'web_voice',
      outcome: 'thinking',
      rejection_reason: null,
      duration_sec: 112,
      deposit_cents: 189000,
      total_cents: 945000,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Confirmed guest list (12 corporate guests) for Thursday 4h coastal tour (4,725 AED incl. VAT). Confirming exact arrival time with partner; payment link sent on WhatsApp.',
      transcript: [
        {
          speaker: 'client',
          time: '00:03',
          text: 'Checking if Azimut 68ft is free this Thursday evening for 12 corporate guests?',
        },
        {
          speaker: 'ai',
          time: '00:10',
          text: 'Yes, Azimut 68ft Italian White is open this Thursday! 4 hours is 4,500 AED plus 5% VAT (4,725 AED total), and a 945 AED deposit locks your slot immediately.',
        },
        {
          speaker: 'client',
          time: '00:24',
          text: 'Sounds great, send me the link — let me confirm 5 PM vs 6 PM with my partner in an hour.',
        },
      ],
      created_at: hoursAgo(49.0),
      is_sample: true,
    },
    {
      id: 'vc-908h',
      customer_name: 'Maksimilian Orlov',
      customer_phone: '+971508824119',
      item_name: 'Mercedes-Maybach S680 Chauffeur',
      lang: 'ru',
      direction: 'outbound_callback',
      outcome: 'rejected',
      rejection_reason: 'booked_elsewhere',
      duration_sec: 64,
      deposit_cents: 0,
      total_cents: 199500,
      currency: 'AED',
      recording_url: null,
      ai_summary:
        'Hotel concierge arranged complimentary airport transfer 10 minutes prior to callback.',
      transcript: [
        {
          speaker: 'ai',
          time: '00:02',
          text: 'Здравствуйте, Максим! Звоню по вашей заявке на Maybach S680 с водителем из аэропорта DXB.',
        },
        {
          speaker: 'client',
          time: '00:10',
          text: 'Спасибо за быстрый звонок, но отель только что подтвердил нам свой бесплатный трансфер.',
        },
      ],
      created_at: hoursAgo(68.0),
      is_sample: true,
    },
  ]
}

export async function getVoiceCalls(): Promise<VoiceCallRecord[]> {
  if (isBlobConfigured()) {
    const stored = await readBlobJson<VoiceCallRecord[]>(CALLS_BLOB_PATH)
    if (Array.isArray(stored) && stored.length > 0) {
      memoryCalls = stored
      return stored
    }
  }
  if (memoryCalls && memoryCalls.length > 0) {
    return memoryCalls
  }
  const seeded = getSeedVoiceCalls()
  memoryCalls = seeded
  return seeded
}

export async function appendVoiceCall(record: VoiceCallRecord): Promise<VoiceCallRecord[]> {
  const existing = await getVoiceCalls()
  const updated = [record, ...existing.filter((c) => c.id !== record.id)].slice(0, 120)
  memoryCalls = updated
  if (isBlobConfigured()) {
    await writeBlobJson(CALLS_BLOB_PATH, updated)
  }
  return updated
}

export function classifyCallOutcomeFromText(
  transcript: TranscriptTurn[]
): { outcome: CallOutcome; rejection_reason: RejectionReasonCode | null } {
  const clientText = transcript
    .filter((t) => t.speaker === 'client')
    .map((t) => t.text.toLowerCase())
    .join(' ')

  if (/expensive|too much|above budget|over budget|дорого|бюджет|غالي|مرتفع|فوق الميزانية/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'price_high' }
  }
  if (/no deposit|without deposit|security deposit|без залога|без депозита|بدون تأمين|بدون عربون/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'security_deposit' }
  }
  if (/already booked|another company|hotel transfer|уже взял|другой компании|حجزت من مكان آخر/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'booked_elsewhere' }
  }
  if (/pass for today|wrong date|not available tonight|не подходит время|الموعد غير مناسب/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'date_unavailable' }
  }
  if (/pay now|send link|send to whatsapp|book it|lock it|оплачу|кидай|бронируй|أرسل الرابط|أحجز/.test(clientText)) {
    return { outcome: 'purchased', rejection_reason: null }
  }
  if (transcript.length <= 2) {
    return { outcome: 'rejected', rejection_reason: 'just_browsing' }
  }
  return { outcome: 'thinking', rejection_reason: null }
}

export function computeCallAnalytics(
  calls: VoiceCallRecord[],
  currency = 'AED'
): CallAnalyticsSummary {
  const totalCalls = calls.length
  const purchased = calls.filter((c) => c.outcome === 'purchased')
  const rejected = calls.filter((c) => c.outcome === 'rejected')
  const thinking = calls.filter((c) => c.outcome === 'thinking' || c.outcome === 'callback_queued')

  const purchasedCount = purchased.length
  const rejectedCount = rejected.length
  const thinkingCount = thinking.length
  const conversionRatePct = totalCalls > 0 ? Math.round((purchasedCount / totalCalls) * 100) : 0

  const capturedDepositCents = purchased.reduce((acc, c) => acc + (c.deposit_cents || 0), 0)
  const capturedRevenueCents = purchased.reduce((acc, c) => acc + (c.total_cents || 0), 0)

  const reasonsOrder: RejectionReasonCode[] = [
    'price_high',
    'security_deposit',
    'date_unavailable',
    'booked_elsewhere',
    'just_browsing',
  ]
  const reasonCounts: Record<RejectionReasonCode, number> = {
    price_high: 0,
    security_deposit: 0,
    date_unavailable: 0,
    booked_elsewhere: 0,
    just_browsing: 0,
  }
  for (const r of rejected) {
    const code = r.rejection_reason || 'just_browsing'
    reasonCounts[code] = (reasonCounts[code] || 0) + 1
  }

  const rejectionBreakdown = reasonsOrder.map((reason) => {
    const count = reasonCounts[reason]
    const pct = rejectedCount > 0 ? Math.round((count / rejectedCount) * 100) : 0
    return { reason, count, pct }
  })

  // 7-day bucket series
  const days: Array<{ key: string; dayLabel: string; calls: number; purchased: number; rejected: number }> = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400 * 1000)
    const key = d.toISOString().slice(0, 10)
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' })
    days.push({ key, dayLabel, calls: 0, purchased: 0, rejected: 0 })
  }
  for (const c of calls) {
    const k = (c.created_at || '').slice(0, 10)
    const bucket = days.find((d) => d.key === k) || days[days.length - 1]
    if (bucket) {
      bucket.calls += 1
      if (c.outcome === 'purchased') bucket.purchased += 1
      if (c.outcome === 'rejected') bucket.rejected += 1
    }
  }

  const engaged = calls.filter((c) => c.duration_sec >= 25 || c.transcript.length >= 2).length
  const paymentLinkSent = purchasedCount + thinkingCount

  return {
    totalCalls,
    purchasedCount,
    rejectedCount,
    thinkingCount,
    conversionRatePct,
    capturedDepositCents,
    capturedRevenueCents,
    currency,
    funnel: {
      contacted: totalCalls,
      engaged: Math.max(engaged, paymentLinkSent),
      paymentLinkSent,
      purchased: purchasedCount,
    },
    rejectionBreakdown,
    dailySeries: days.map(({ dayLabel, calls: dc, purchased: dp, rejected: dr }) => ({
      dayLabel,
      calls: dc,
      purchased: dp,
      rejected: dr,
    })),
  }
}
