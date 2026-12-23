'use client'

import type { NicheId } from '@/lib/types/database'

export type VoiceTierId = 'vip' | 'eco'

export interface UpsellItem {
  id: string
  name: { en: string; ru: string; ar: string }
  priceLabel: string
  enabled: boolean
}

export interface KnowledgeRule {
  id: string
  title: { en: string; ru: string; ar: string }
  body: { en: string; ru: string; ar: string }
}

export interface SandboxState {
  voiceTier: VoiceTierId
  hybridFallback: boolean
  autoTopup: boolean
  totalMinutes: number
  usedMinutes: number
  dailyAvgMinutes: number
  chatTokensRemaining: number
  chatTokensUsed: number
  upsellsByNiche: Record<NicheId, UpsellItem[]>
  knowledgeRules: KnowledgeRule[]
}

export interface TopupPackage {
  id: 'pack_100' | 'pack_500' | 'pack_1500'
  minutes: number
  priceUsd: number
  badge?: string
  discountLabel?: string
}

/** Public catalog packages — final retail prices only. */
export const VOICE_TOPUP_PACKAGES: TopupPackage[] = [
  { id: 'pack_100', minutes: 100, priceUsd: 12 },
  { id: 'pack_500', minutes: 500, priceUsd: 49, badge: 'popular', discountLabel: '-10%' },
  { id: 'pack_1500', minutes: 1500, priceUsd: 129, badge: 'season', discountLabel: '-20%' },
]

const STORAGE_KEY = 'ac_broker_sandbox_v1'

export function createDefaultSandboxState(): SandboxState {
  return {
    voiceTier: 'vip',
    hybridFallback: true,
    autoTopup: true,
    totalMinutes: 500,
    usedMinutes: 416,
    dailyAvgMinutes: 21,
    chatTokensRemaining: 42000,
    chatTokensUsed: 458000,
    upsellsByNiche: {
      yacht: [
        {
          id: 'yacht-jetski',
          name: { en: 'Jet-Ski (1 hr, 2 units)', ru: 'Гидроциклы (1 час, 2 шт)', ar: 'جت سكي (ساعة، قطعتان)' },
          priceLabel: '600 AED',
          enabled: true,
        },
        {
          id: 'yacht-decor',
          name: { en: 'Event Decor & Cake', ru: 'Украшение и торт', ar: 'تزيين وكعكة مناسبات' },
          priceLabel: '450 AED',
          enabled: true,
        },
        {
          id: 'yacht-dj',
          name: { en: 'Live DJ & Sound System', ru: 'Живой DJ и звук', ar: 'دي جي ونظام صوت' },
          priceLabel: '900 AED',
          enabled: false,
        },
      ],
      rental: [
        {
          id: 'rental-airport',
          name: { en: 'DXB Airport VIP Delivery', ru: 'Подача в аэропорт DXB', ar: 'توصيل VIP لمطار دبي' },
          priceLabel: '0 AED',
          enabled: true,
        },
        {
          id: 'rental-cdw',
          name: { en: 'Full Zero-Deductible Insurance', ru: 'Полная страховка без франшизы', ar: 'تأمين شامل بدون تحمّل' },
          priceLabel: '450 AED / day',
          enabled: true,
        },
        {
          id: 'rental-childseat',
          name: { en: 'VIP Child Safety Seat', ru: 'Детское VIP кресло', ar: 'مقعد أطفال فاخر' },
          priceLabel: '150 AED',
          enabled: false,
        },
      ],
      stays: [
        {
          id: 'stays-chef',
          name: { en: 'Private Chef Dinner', ru: 'Личный шеф-повар (ужин)', ar: 'شيف خاص للعشاء' },
          priceLabel: '1,200 AED',
          enabled: true,
        },
        {
          id: 'stays-transfer',
          name: { en: 'Maybach Airport Pickup', ru: 'Трансфер из аэропорта на Maybach', ar: 'توصيل مايباخ من المطار' },
          priceLabel: '850 AED',
          enabled: true,
        },
        {
          id: 'stays-nanny',
          name: { en: 'Full-Day Private Nanny', ru: 'Няня на целый день', ar: 'مربية خاصة ليوم كامل' },
          priceLabel: '500 AED',
          enabled: false,
        },
      ],
      chauffeur: [
        {
          id: 'ch-fasttrack',
          name: { en: 'Airport Fast-Track Meet & Greet', ru: 'Fast-Track встреча в аэропорту', ar: 'استقبال سريع في المطار' },
          priceLabel: '350 AED',
          enabled: true,
        },
        {
          id: 'ch-refresh',
          name: { en: 'Wi-Fi & Chilled Refreshments', ru: 'Wi-Fi и прохладительные напитки', ar: 'واي فاي وضيافة باردة' },
          priceLabel: '0 AED',
          enabled: true,
        },
        {
          id: 'ch-bodyguard',
          name: { en: 'Executive Close Protection', ru: 'Личная охрана', ar: 'حماية شخصية خاصة' },
          priceLabel: '1,400 AED',
          enabled: false,
        },
      ],
    },
    knowledgeRules: [
      {
        id: 'rule-docs',
        title: {
          en: 'Required Documents',
          ru: 'Необходимые документы',
          ar: 'المستندات المطلوبة',
        },
        body: {
          en: 'Passport or Emirates ID (+ international driving license for car rentals). Uploaded directly via the QR voucher after the 20% deposit.',
          ru: 'Паспорт или Emirates ID (+ международные права для авто). Загружаются по QR-ваучеру после депозита 20%.',
          ar: 'جواز السفر أو الهوية الإماراتية (+ رخصة قيادة دولية للسيارات). تُرفع عبر قسيمة QR بعد عربون 20%.',
        },
      },
      {
        id: 'rule-cancel',
        title: {
          en: 'Cancellation Policy',
          ru: 'Правила отмены',
          ar: 'سياسة الإلغاء',
        },
        body: {
          en: 'Free cancellation or reschedule up to 24 hours prior to departure/pickup with a 100% deposit refund.',
          ru: 'Бесплатная отмена или перенос за 24 часа до начала с возвратом 100% депозита.',
          ar: 'إلغاء أو إعادة جدولة مجانية قبل 24 ساعة من الموعد مع استرداد العربون بالكامل.',
        },
      },
      {
        id: 'rule-discount',
        title: {
          en: 'Maximum AI Discount Limit',
          ru: 'Лимит скидки для AI',
          ar: 'حد الخصم المسموح للذكاء الاصطناعي',
        },
        body: {
          en: 'AI may offer up to 10% off on 4-hour / 3-day packages only. Any larger discount request must be transferred to the manager.',
          ru: 'AI может предложить максимум 10% на пакеты от 4 часов / 3 дней. Остальные запросы передаются менеджеру.',
          ar: 'يمكن للذكاء الاصطناعي تقديم خصم حتى 10% فقط للباقات الطويلة. ما زاد عن ذلك يُحوّل للمدير.',
        },
      },
    ],
  }
}

export function loadSandboxState(): SandboxState {
  if (typeof window === 'undefined') return createDefaultSandboxState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultSandboxState()
    const parsed = JSON.parse(raw) as Partial<SandboxState>
    const base = createDefaultSandboxState()
    return {
      ...base,
      ...parsed,
      upsellsByNiche: {
        ...base.upsellsByNiche,
        ...(parsed.upsellsByNiche || {}),
      },
      knowledgeRules: Array.isArray(parsed.knowledgeRules) ? parsed.knowledgeRules : base.knowledgeRules,
    }
  } catch {
    return createDefaultSandboxState()
  }
}

export function saveSandboxState(state: SandboxState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function resetSandboxState(): SandboxState {
  const fresh = createDefaultSandboxState()
  saveSandboxState(fresh)
  return fresh
}
