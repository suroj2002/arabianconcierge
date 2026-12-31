// ============================================================
// Centralized Authoritative Business Rules & Human Handoff Layer
// Shared by AI Text Chat, Live Voice AI, and WhatsApp Cloud API
// so all channels quote identical server-verified prices, taxes,
// deposit percentages, enabled add-ons, and human handoff triggers.
// ============================================================
import { getFallbackCatalog, type CatalogItemView } from '@/lib/catalog-fallback'
import { calculatePrice } from '@/lib/utils/price'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

export interface HandoffCheckResult {
  shouldHandoff: boolean
  reason?:
    | 'manager_requested'
    | 'discount_exception'
    | 'payment_dispute'
    | 'availability_uncertain'
  message?: string
}

const HANDOFF_MESSAGES: Record<Lang, Record<NonNullable<HandoffCheckResult['reason']>, string>> = {
  en: {
    manager_requested:
      'Connecting you to a senior concierge manager now. Our team will assist you directly while your booking details are preserved.',
    discount_exception:
      'Custom pricing or special discount exceptions require manager approval. I am handing this conversation to our senior desk now.',
    payment_dispute:
      'Payment, refund, or billing disputes are handled directly by a human specialist. Transferring you to our concierge manager now.',
    availability_uncertain:
      'Live availability for this custom schedule requires operator confirmation. Connecting you with our manager now.',
  },
  ru: {
    manager_requested:
      'Передаю ваш запрос старшему менеджеру. Специалист свяжется с вами напрямую, все детали диалога сохранены.',
    discount_exception:
      'Индивидуальная скидка или особые условия требуют согласования с менеджером. Передаю диалог оператору.',
    payment_dispute:
      'Вопросы по возвратам и спорным платежам решает живой специалист. Передаю обращение менеджеру.',
    availability_uncertain:
      'Точное наличие на нестандартное время требует подтверждения оператора. Подключаю менеджера.',
  },
  ar: {
    manager_requested:
      'جارٍ تحويلك الآن إلى مدير الحجوزات لمساعدتك بشكل مباشر مع الاحتفاظ بكامل تفاصيل طلبك.',
    discount_exception:
      'الخصومات الخاصة أو الاستثناءات تتطلب موافقة الإدارة. أقوم بتحويل المحادثة إلى المدير المختص الآن.',
    payment_dispute:
      'يتم التعامل مع طلبات الاسترداد أو النزاعات المالية عبر مختص بشري مباشرة. يتم تحويلك الآن.',
    availability_uncertain:
      'يتطلب التوفر لهذا الموعد المخصص تأكيد المشغّل. جارٍ ربطك بالمدير الآن.',
  },
}

export function detectHumanHandoff(message: string, lang: Lang): HandoffCheckResult {
  const lower = (message || '').toLowerCase()
  if (
    /\b(manager|human|agent|person|operator|talk to someone)\b|менеджер|оператор|человек|живой|مدير|موظف|بشري/.test(
      lower
    )
  ) {
    return {
      shouldHandoff: true,
      reason: 'manager_requested',
      message: HANDOFF_MESSAGES[lang].manager_requested,
    }
  }
  if (/\b(refund|chargeback|dispute|double charged)\b|возврат|спор|списали дважды|استرداد|نزاع/.test(lower)) {
    return {
      shouldHandoff: true,
      reason: 'payment_dispute',
      message: HANDOFF_MESSAGES[lang].payment_dispute,
    }
  }
  if (
    /\b(custom discount|50% off|40% off|30% off|special rate|waive deposit)\b|скидк[ау] (30|40|50)|без предоплаты|خصم خاص|بدون عربون/.test(
      lower
    )
  ) {
    return {
      shouldHandoff: true,
      reason: 'discount_exception',
      message: HANDOFF_MESSAGES[lang].discount_exception,
    }
  }
  return { shouldHandoff: false }
}

export function getAuthoritativeQuote(params: {
  niche: NicheId
  market: MarketId
  itemId?: string
  durationValue?: string
  lang: Lang
}) {
  const resolvedNiche: NicheId =
    params.market === 'riyadh' && params.niche === 'yacht' ? 'chauffeur' : params.niche
  const catalog = getFallbackCatalog(resolvedNiche, params.market)
  const item: CatalogItemView =
    catalog.items.find((i) => i.id === params.itemId && i.status === 'available') ||
    catalog.items.find((i) => i.status === 'available') ||
    catalog.items[0]

  const duration =
    catalog.niche.durations.find((d) => d.value === params.durationValue) ||
    catalog.niche.durations[0]

  const calc = calculatePrice({
    basePriceCents: item.basePriceCents,
    durationMultiplier: duration.mult,
    vatRate: catalog.market.vatRate,
    currency: catalog.market.currency,
    locale: params.lang,
  })

  return {
    niche: catalog.niche,
    market: catalog.market,
    item,
    duration,
    calc,
  }
}
