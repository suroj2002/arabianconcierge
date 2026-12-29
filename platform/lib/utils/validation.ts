// ============================================================
// Validation Utilities (Zod schemas — auto-normalizing phone & safe image paths)
// ============================================================
import { z } from 'zod'

// Auto-normalize phone inputs (+971 50 123 4567 -> +971501234567, 97150... -> +97150...)
export const phoneSchema = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  const stripped = val.replace(/[\s\-().]/g, '')
  if (/^[1-9]\d{6,14}$/.test(stripped)) return `+${stripped}`
  return stripped
}, z.string().regex(/^\+[1-9]\d{6,14}$/, 'Enter a valid international phone number (e.g. +971501234567)'))

export const emailSchema = z.string().email('Invalid email address').optional().or(z.literal(''))
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour)')
export const langSchema = z.enum(['en', 'ru', 'ar'])
export const currencySchema = z.enum(['AED', 'SAR', 'QAR', 'OMR', 'USD', 'EUR'])
export const marketSchema = z.enum(['dubai', 'riyadh', 'jeddah', 'doha', 'muscat'])
export const nicheSchema = z.enum(['yacht', 'chauffeur', 'rental', 'stays'])
export const bookingStatusSchema = z.enum([
  'pending',
  'awaiting_verification',
  'deposit_paid',
  'full_paid',
  'cancelled',
  'refunded',
  'failed',
])
export const itemStatusSchema = z.enum(['available', 'booked', 'maintenance', 'inactive'])

// Accept either full https:// URLs or clean relative /images/... paths
export const assetUrlSchema = z.string().refine(
  (v) => v.startsWith('/') || /^https?:\/\//i.test(v),
  'Must be a valid URL or /images/... path'
)

export const bookingFormSchema = z.object({
  itemId: z.string().min(1, 'Item ID is required').max(100),
  operatorSlug: z.string().max(100).optional(),
  brandName: z.string().max(100).optional(),
  operatorWhatsApp: z.string().max(30).optional(),
  market: marketSchema.optional(),
  niche: nicheSchema.optional(),
  lang: langSchema.optional(),
  paymentChoice: z.enum(['deposit_online', 'payment_link_hold', 'sandbox_test']).optional(),
  paymentLinkUrl: z.string().url().max(500).optional().or(z.literal('')),
  variantId: z.string().max(80).optional(),
  variantLabel: z.string().max(120).optional(),
  paymentReference: z.string().max(240).optional(),
  aiChatSummary: z.string().max(1500).optional(),
  startDate: dateSchema,
  endDate: dateSchema,
  startTime: timeSchema,
  durationValue: z.string().min(1, 'Duration is required').max(30),
  customerName: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  customerPhone: phoneSchema,
  customerEmail: emailSchema,
  extraInfo: z.string().max(1000).optional(),
})

export type BookingFormInput = z.infer<typeof bookingFormSchema>

export const bookingCreateSchema = bookingFormSchema.extend({
  operatorId: z.string().uuid(),
  basePriceCents: z.number().int().positive(),
  durationMultiplier: z.number().positive(),
  vatRate: z.number().min(0).max(1),
  currency: currencySchema,
})

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>

// operatorId is optional here because POST /api/admin/items injects authenticated auth.uid()!
export const itemCreateSchema = z.object({
  operatorId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(50),
  tag: z.object({
    en: z.string().min(1),
    ru: z.string().min(1),
    ar: z.string().min(1),
  }),
  specs: z.object({
    en: z.string().min(1),
    ru: z.string().min(1),
    ar: z.string().min(1),
  }),
  amenities: z.object({
    en: z.array(z.string()).default([]),
    ru: z.array(z.string()).default([]),
    ar: z.array(z.string()).default([]),
  }).default({ en: [], ru: [], ar: [] }),
  images: z.object({
    hero: assetUrlSchema.optional(),
    gallery: z.array(assetUrlSchema).default([]),
    thumb: assetUrlSchema.optional(),
  }).optional(),
  model3dUrl: assetUrlSchema.optional(),
  sketchfabId: z.string().max(80).optional(),
  basePriceCents: z.number().int().positive(),
  currency: currencySchema,
  vatRate: z.number().min(0).max(1).default(0),
  unitsTotal: z.number().int().positive().default(1),
  unitsAvailable: z.number().int().nonnegative().default(1),
  sortOrder: z.number().int().default(0),
  notes: z.object({
    en: z.string().optional(),
    ru: z.string().optional(),
    ar: z.string().optional(),
  }).optional(),
})

export type ItemCreateInput = z.infer<typeof itemCreateSchema>

export const availabilityBlockSchema = z.object({
  itemId: z.string().uuid(),
  unitIndex: z.number().int().nonnegative().default(0),
  startDate: dateSchema,
  endDate: dateSchema,
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  reason: z.enum(['booked', 'hold', 'maintenance', 'owner_use', 'blocked']).default('booked'),
  notes: z.string().max(500).optional(),
})

export type AvailabilityBlockInput = z.infer<typeof availabilityBlockSchema>

export const aiChatSchema = z.object({
  message: z.string().trim().min(1).max(280),
  lang: langSchema,
  operatorId: z.string().uuid().optional(),
  operatorSlug: z.string().max(100).optional(),
  brandName: z.string().max(80).optional(),
  niche: nicheSchema,
  market: marketSchema,
  sessionId: z.string().min(1).max(120),
  lockedItemIds: z.array(z.string().max(160)).max(80).optional(),
  allowedUpsells: z.string().max(600).optional(),
  customRules: z.string().max(1200).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(800),
      })
    )
    .max(12)
    .optional(),
})

export type AiChatInput = z.infer<typeof aiChatSchema>

export const checkoutSessionSchema = z.object({
  bookingId: z.string().uuid(),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
})

export type CheckoutSessionInput = z.infer<typeof checkoutSessionSchema>

export function validateSchema<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): { success: true; data: T } | { success: false; errors: z.ZodError } {
  const result = schema.safeParse(data)
  if (result.success) return { success: true, data: result.data }
  return { success: false, errors: result.error }
}

export function sanitizeString(str: string, maxLength = 1000): string {
  return str
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .slice(0, maxLength)
    .trim()
}
