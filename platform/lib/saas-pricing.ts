// ============================================================
// Centralized SaaS Subscription Plans & Versioned Voice AI Pricing
//  - Separates monthly subscription plans from prepaid voice minute packs
//  - Preserves historical v1 ($12/$49/$129) compatibility while defaulting
//    all NEW purchases to v2 ($29/$119/$299)
//  - Includes admin-only operating cost & contribution margin calculator
// ============================================================
import type { Lang } from '@/lib/types/database'

export type SaasPlanId = 'starter' | 'business' | 'premium' | 'founding_partner'

export interface SaasPlanConfig {
  id: SaasPlanId
  name: string
  monthlyUsd: number
  setupUsd: number
  includedVoiceMinutes: number
  badge?: Record<Lang, string>
  tagline: Record<Lang, string>
  features: Record<Lang, string[]>
  offerOnly?: boolean
  paddlePriceEnvKey: string
  paddleCheckoutUrlEnvKey: string
}

export const SAAS_PLANS: SaasPlanConfig[] = [
  {
    id: 'starter',
    name: 'STARTER',
    monthlyUsd: 99,
    setupUsd: 299,
    includedVoiceMinutes: 30,
    tagline: {
      en: 'For single-fleet operators starting 24/7 AI lead capture.',
      ru: 'Для операторов с одним направлением и запуском 24/7 AI-приёма заявок.',
      ar: 'للمشغلين ذوي الأسطول الواحد لبدء استقبال الطلبات بالذكاء الاصطناعي 24/7.',
    },
    features: {
      en: [
        '30 included Voice AI minutes / month',
        '24/7 AI Text Concierge (EN / RU / AR)',
        '20% deposit slot lock & 15-min hold',
        'Telegram booking alerts & 1-click verify',
        'White-label storefront or 1-line widget',
      ],
      ru: [
        '30 голосовых минут AI / месяц включено',
        'Текстовый AI-консьерж 24/7 (EN / RU / AR)',
        'Фиксация слота депозитом 20% и холд 15 мин',
        'Telegram-уведомления и проверка в 1 клик',
        'Витрина под вашим брендом или виджет в 1 строку',
      ],
      ar: [
        '30 دقيقة صوتية AI شهرياً مشمولة',
        'مساعد نصي 24/7 (EN / RU / AR)',
        'قفل الموعد بعربون 20% وحجز مؤقت 15 دقيقة',
        'تنبيهات تيليجرام وتأكيد بنقرة واحدة',
        'واجهة بعلامتك التجارية أو ودجت بسطر واحد',
      ],
    },
    paddlePriceEnvKey: 'PADDLE_PRICE_PLAN_STARTER',
    paddleCheckoutUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PLAN_STARTER_URL',
  },
  {
    id: 'business',
    name: 'BUSINESS',
    monthlyUsd: 199,
    setupUsd: 499,
    includedVoiceMinutes: 100,
    badge: { en: 'Most Popular', ru: 'Популярный', ar: 'الأكثر طلباً' },
    tagline: {
      en: 'For active GCC agencies needing higher voice capacity & multi-gateway checkout.',
      ru: 'Для активных агентств GCC с большим объёмом звонков и онлайн-оплатой.',
      ar: 'للشركات النشطة في الخليج التي تحتاج سعة صوتية أكبر وبوابات دفع متعددة.',
    },
    features: {
      en: [
        '100 included Voice AI minutes / month',
        'Ultra-Human VIP + Eco AI voice profiles',
        'Stripe, Ziina & USDT TRC20 verification',
        'Call recordings, transcripts & ROI analytics',
        'WhatsApp Cloud API ready (pending Meta setup)',
      ],
      ru: [
        '100 голосовых минут AI / месяц включено',
        'Профили голоса Ultra-Human VIP и Eco AI',
        'Stripe, Ziina и проверка USDT TRC20',
        'Записи звонков, транскрипты и ROI-аналитика',
        'Готовность к WhatsApp Cloud API (после настройки Meta)',
      ],
      ar: [
        '100 دقيقة صوتية AI شهرياً مشمولة',
        'محرك صوت Ultra-Human VIP و Eco AI',
        'Stripe و Ziina والتحقق من USDT TRC20',
        'تسجيل المكالمات والنصوص وتحليلات العائد',
        'جاهز لـ WhatsApp Cloud API (بانتظار اعتماد Meta)',
      ],
    },
    paddlePriceEnvKey: 'PADDLE_PRICE_PLAN_BUSINESS',
    paddleCheckoutUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PLAN_BUSINESS_URL',
  },
  {
    id: 'premium',
    name: 'PREMIUM',
    monthlyUsd: 399,
    setupUsd: 999,
    includedVoiceMinutes: 300,
    tagline: {
      en: 'For multi-branch luxury fleets with dedicated deployment & priority onboarding.',
      ru: 'Для крупных компаний с выделенным инстансом и приоритетным запуском.',
      ar: 'للأساطيل الكبيرة مع خادم مخصص وتشغيل ذو أولوية.',
    },
    features: {
      en: [
        '300 included Voice AI minutes / month',
        'Dedicated isolated Vercel/Docker instance',
        'Custom domain + bespoke UI integration',
        'Admin 2FA, audit trail & custom business rules',
        'Priority onboarding & configuration support',
      ],
      ru: [
        '300 голосовых минут AI / месяц включено',
        'Выделенный изолированный инстанс Vercel/Docker',
        'Свой домен + индивидуальная интеграция UI',
        '2FA в админке, журнал аудита и свои правила',
        'Приоритетный запуск и настройка',
      ],
      ar: [
        '300 دقيقة صوتية AI شهرياً مشمولة',
        'بيئة تشغيل مستقلة ومعزولة (Vercel/Docker)',
        'نطاق مخصص وتكامل واجهة حسب الطلب',
        'مصادقة ثنائية 2FA وسجل تدقيق وقواعد مخصصة',
        'أولوية في الإعداد والدعم الفني',
      ],
    },
    paddlePriceEnvKey: 'PADDLE_PRICE_PLAN_PREMIUM',
    paddleCheckoutUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PLAN_PREMIUM_URL',
  },
  {
    id: 'founding_partner',
    name: 'FOUNDING PARTNER',
    monthlyUsd: 149,
    setupUsd: 199,
    includedVoiceMinutes: 50,
    offerOnly: true,
    badge: { en: 'Partner Offer', ru: 'Партнёрский тариф', ar: 'عرض الشركاء' },
    tagline: {
      en: 'Limited early-partner rate available through approved partner onboarding.',
      ru: 'Специальный тариф для первых партнёров по согласованному предложению.',
      ar: 'تعرفة خاصة للشركاء الأوائل عبر عرض معتمد ومخصص.',
    },
    features: {
      en: [
        '50 included Voice AI minutes / month',
        'Full AI Chat + Voice + Deposit Slot Lock',
        '50/50 agency partner co-selling compatible',
      ],
      ru: [
        '50 голосовых минут AI / месяц включено',
        'Полный AI-чат + голос + фиксация слотов',
        'Совместимо с партнёрской программой',
      ],
      ar: [
        '50 دقيقة صوتية AI شهرياً مشمولة',
        'محادثة وصوت AI مع قفل الموعد بالعربون',
        'متوافق مع برنامج الشركاء المعتمد',
      ],
    },
    paddlePriceEnvKey: 'PADDLE_PRICE_PLAN_FOUNDING',
    paddleCheckoutUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PLAN_FOUNDING_URL',
  },
]

export interface VoicePackageConfig {
  id: 'pack_100' | 'pack_500' | 'pack_1500'
  minutes: number
  priceUsd: number
  version: 'v2'
  legacyPriceUsd: number
  badge?: 'popular' | 'season'
  discountLabel?: string
  paddlePriceEnvKey: string
  paddleUrlEnvKey: string
}

/**
 * Versioned v2 Voice Minute Packages (new purchases).
 * Historical v1 invoices ($12/$49/$129) remain honored for past transactions
 * without altering existing balances.
 */
export const VOICE_PACKAGES_V2: VoicePackageConfig[] = [
  {
    id: 'pack_100',
    minutes: 100,
    priceUsd: 29,
    version: 'v2',
    legacyPriceUsd: 12,
    paddlePriceEnvKey: 'PADDLE_PRICE_PACK_100',
    paddleUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PACK_100_URL',
  },
  {
    id: 'pack_500',
    minutes: 500,
    priceUsd: 119,
    version: 'v2',
    legacyPriceUsd: 49,
    badge: 'popular',
    discountLabel: '-18%',
    paddlePriceEnvKey: 'PADDLE_PRICE_PACK_500',
    paddleUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PACK_500_URL',
  },
  {
    id: 'pack_1500',
    minutes: 1500,
    priceUsd: 299,
    version: 'v2',
    legacyPriceUsd: 129,
    badge: 'season',
    discountLabel: '-31%',
    paddlePriceEnvKey: 'PADDLE_PRICE_PACK_1500',
    paddleUrlEnvKey: 'NEXT_PUBLIC_PADDLE_PACK_1500_URL',
  },
]

export function getVoicePackageV2(id: string): VoicePackageConfig | null {
  return VOICE_PACKAGES_V2.find((p) => p.id === id) || null
}

export interface VoiceCostProfile {
  profileName: 'vip' | 'eco'
  vapiHostingPerMin: number
  sttPerMin: number
  ttsPerMin: number
  llmPerMin: number
  telephonyPerMin: number
  otherPerMin: number
  paymentFeePercent: number
  paymentFeeFixedUsd: number
}

/** Default example estimates for Admin Cost Calculator (explicitly labeled as estimates). */
export const DEFAULT_VOICE_COST_PROFILES: Record<'vip' | 'eco', VoiceCostProfile> = {
  vip: {
    profileName: 'vip',
    vapiHostingPerMin: 0.05,
    sttPerMin: 0.015,
    ttsPerMin: 0.045,
    llmPerMin: 0.015,
    telephonyPerMin: 0.015,
    otherPerMin: 0.0,
    paymentFeePercent: 5.0,
    paymentFeeFixedUsd: 0.5,
  },
  eco: {
    profileName: 'eco',
    vapiHostingPerMin: 0.02,
    sttPerMin: 0.008,
    ttsPerMin: 0.01,
    llmPerMin: 0.005,
    telephonyPerMin: 0.012,
    otherPerMin: 0.0,
    paymentFeePercent: 5.0,
    paymentFeeFixedUsd: 0.5,
  },
}

export function computePackageUnitEconomics(params: {
  priceUsd: number
  minutes: number
  costProfile: VoiceCostProfile
}) {
  const costPerMin =
    params.costProfile.vapiHostingPerMin +
    params.costProfile.sttPerMin +
    params.costProfile.ttsPerMin +
    params.costProfile.llmPerMin +
    params.costProfile.telephonyPerMin +
    params.costProfile.otherPerMin
  const estimatedPackageCost = costPerMin * params.minutes
  const paymentFee =
    params.priceUsd * (params.costProfile.paymentFeePercent / 100) +
    params.costProfile.paymentFeeFixedUsd
  const contributionUsd = params.priceUsd - estimatedPackageCost - paymentFee
  const marginPct = params.priceUsd > 0 ? (contributionUsd / params.priceUsd) * 100 : 0

  return {
    costPerMin: Number(costPerMin.toFixed(4)),
    estimatedPackageCost: Number(estimatedPackageCost.toFixed(2)),
    paymentFee: Number(paymentFee.toFixed(2)),
    contributionUsd: Number(contributionUsd.toFixed(2)),
    marginPct: Number(marginPct.toFixed(1)),
    isNegativeMargin: contributionUsd < 0,
  }
}
