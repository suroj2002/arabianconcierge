// ============================================================
// Price Formatting & Calculation Utilities (Fixed 3-decimal OMR & Stripe rules)
// ============================================================

export function getCurrencyDivisor(currency: string): number {
  if (currency === 'OMR' || currency === 'KWD' || currency === 'BHD') return 1000
  if (currency === 'JPY') return 1
  return 100
}

export function toMinorUnits(amount: number, currency: string): number {
  const divisor = getCurrencyDivisor(currency)
  const raw = Math.round(amount * divisor)
  // Stripe requires 3-decimal currencies (OMR/KWD/BHD) to have last digit 0
  if (divisor === 1000) return Math.round(raw / 10) * 10
  return raw
}

export function toMajorUnits(minorUnits: number, currency: string): number {
  return minorUnits / getCurrencyDivisor(currency)
}

export function formatPrice(
  amountCents: number,
  currency: string,
  locale: 'en' | 'ru' | 'ar' = 'en'
): string {
  const divisor = getCurrencyDivisor(currency)
  const majorAmount = amountCents / divisor
  const maximumFractionDigits = divisor === 1000 ? 2 : divisor === 1 ? 0 : 0
  const loc = locale === 'ar' ? 'ar-AE' : locale === 'ru' ? 'ru-RU' : 'en-US'

  try {
    return `${majorAmount.toLocaleString(loc, {
      minimumFractionDigits: 0,
      maximumFractionDigits,
    })} ${currency}`
  } catch {
    return `${Math.round(majorAmount)} ${currency}`
  }
}

export function formatPriceCompact(
  amountCents: number,
  currency: string,
  locale: 'en' | 'ru' | 'ar' = 'en'
): string {
  return formatPrice(amountCents, currency, locale)
}

export function parsePrice(priceString: string, currency: string): number {
  const cleaned = priceString.replace(/[^\d.,]/g, '').replace(',', '.')
  const amount = parseFloat(cleaned)
  if (!Number.isFinite(amount)) return 0
  return toMinorUnits(amount, currency)
}

export interface PriceCalculationInput {
  basePriceCents: number
  durationMultiplier: number
  vatRate: number
  currency: string
  locale?: 'en' | 'ru' | 'ar'
}

export interface PriceCalculationResult {
  basePriceCents: number
  vatCents: number
  totalCents: number
  depositCents: number
  currency: string
  vatRate: number
  locale: 'en' | 'ru' | 'ar'
  formatted: {
    base: string
    vat: string
    total: string
    deposit: string
  }
}

export function calculatePrice(input: PriceCalculationInput): PriceCalculationResult {
  const { basePriceCents, durationMultiplier, vatRate, currency, locale = 'en' } = input
  const divisor = getCurrencyDivisor(currency)

  const roundStripeSafe = (val: number) =>
    divisor === 1000 ? Math.round(val / 10) * 10 : Math.round(val)

  const baseWithDuration = roundStripeSafe(basePriceCents * durationMultiplier)
  const vatCents = roundStripeSafe(baseWithDuration * vatRate)
  const totalCents = baseWithDuration + vatCents
  const depositCents = roundStripeSafe(totalCents * 0.2)

  return {
    basePriceCents: baseWithDuration,
    vatCents,
    totalCents,
    depositCents,
    currency,
    vatRate,
    locale,
    formatted: {
      base: formatPrice(baseWithDuration, currency, locale),
      vat: formatPrice(vatCents, currency, locale),
      total: formatPrice(totalCents, currency, locale),
      deposit: formatPrice(depositCents, currency, locale),
    },
  }
}

export function calculatePriceFromBooking(
  basePriceCents: number,
  durationMultiplier: number,
  vatRate: number,
  currency: string,
  locale: 'en' | 'ru' | 'ar' = 'en'
): PriceCalculationResult {
  return calculatePrice({ basePriceCents, durationMultiplier, vatRate, currency, locale })
}
