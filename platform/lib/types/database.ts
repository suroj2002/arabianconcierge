// ============================================================
// Database Types (Aligned with upgraded Supabase schema.sql)
// ============================================================

export type Lang = 'en' | 'ru' | 'ar'
export type MarketId = 'dubai' | 'riyadh' | 'jeddah' | 'doha' | 'muscat'
export type NicheId = 'yacht' | 'chauffeur' | 'rental' | 'stays'
export type OperatorPaymentMode = 'sandbox' | 'stripe' | 'ziina' | 'payment_link'

export type Market = {
  id: MarketId | string
  name: Record<Lang, string>
  country: Record<Lang, string>
  currency: string
  currency_symbol: string
  usd_rate: number
  vat_rate: number
  airport: string
  default_lang: Lang
  phone_placeholder: string
  marina: Record<Lang, string>
  areas: Record<Lang, string[]>
  payment_methods: Record<Lang, PaymentMethod[]>
  pay_badges: string[]
  created_at?: string
}

export type PaymentMethod = {
  value: string
  label: string
}

export type Niche = {
  id: NicheId | string
  name: Record<Lang, string>
  theme_class: string
  sound_mode: string
  unit_label: Record<Lang, string>
  badge: Record<Lang, string>
  hero_title: Record<Lang, string>
  hero_sub: Record<Lang, string>
  durations: DurationOption[]
  extra_field: Record<Lang, { label: string; placeholder: string }>
  categories: Category[]
  services: Service[]
  created_at?: string
}

export type DurationOption = {
  value: string
  label: Record<Lang, string>
  mult: number
}

export type Category = {
  id: string
  en: string
  ru: string
  ar: string
}

export type Service = {
  icon: string
  en: [string, string]
  ru: [string, string]
  ar: [string, string]
}

export type Operator = {
  id: string
  brand_name: string
  brand_slug: string
  whatsapp: string
  telegram_chat_id: string | null
  market: string
  niche: string
  default_lang: Lang
  theme: 'light' | 'dark'
  payment_mode: OperatorPaymentMode
  payment_link_url: string | null
  usdt_trc20_wallet: string | null
  stripe_account_id: string | null
  stripe_onboarding_complete: boolean
  commission_rate: number
  is_active: boolean
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type Item = {
  id: string
  operator_id: string
  external_id: string | null
  name: string
  category: string
  tag: Record<Lang, string>
  specs: Record<Lang, string>
  amenities: Record<Lang, string[]>
  images: ItemImages
  model_3d_url: string | null
  sketchfab_id: string | null
  base_price_cents: number
  currency: string
  vat_rate: number
  status: ItemStatus
  units_total: number
  units_available: number
  sort_order: number
  notes: Record<Lang, string> | null
  return_date: string | null
  return_time: string | null
  next_free_time: string | null
  is_featured: boolean
  created_at: string
  updated_at: string
}

export type ItemImages = {
  hero?: string
  gallery?: string[]
  thumb?: string
}

export type ItemStatus = 'available' | 'booked' | 'maintenance' | 'inactive'

export type AvailabilityBlock = {
  id: string
  item_id: string
  unit_index: number
  start_date: string
  end_date: string
  start_time: string | null
  end_time: string | null
  reason: BlockReason
  booking_id: string | null
  expires_at: string | null
  notes: string | null
  created_at: string
}

export type BlockReason = 'booked' | 'hold' | 'maintenance' | 'owner_use' | 'blocked'

export type Booking = {
  id: string
  operator_id: string
  item_id: string
  customer_name: string
  customer_phone: string
  customer_email: string | null
  extra_info: string | null
  start_date: string
  end_date: string
  start_time: string
  duration_value: string
  duration_multiplier: number
  base_price_cents: number
  vat_cents: number
  total_cents: number
  deposit_cents: number
  currency: string
  payment_status: BookingStatus
  payment_type: PaymentType
  payment_method: string
  verification_token: string | null
  hold_expires_at: string | null
  stripe_session_id: string | null
  stripe_payment_intent_id: string | null
  stripe_checkout_url: string | null
  confirmed_by_operator: boolean
  confirmed_at: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  refunded_at: string | null
  refund_reason: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type BookingStatus =
  | 'pending'
  | 'awaiting_verification'
  | 'deposit_paid'
  | 'full_paid'
  | 'cancelled'
  | 'refunded'
  | 'failed'

export type PaymentType = 'deposit' | 'full'

export type AuditLog = {
  id: number
  operator_id: string | null
  booking_id: string | null
  item_id: string | null
  action: string
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  ip_address: string | null
  user_agent: string | null
  created_at: string
}

export type AiChatLog = {
  id: number
  operator_id: string | null
  session_id: string
  user_ip: string | null
  lang: string
  message: string
  reply: string
  model: string | null
  tokens_used: number | null
  latency_ms: number | null
  created_at: string
}

export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: string; code?: string }

export type PaginatedResponse<T> = {
  data: T[]
  count: number
  page: number
  pageSize: number
  totalPages: number
}

export type BookingFormData = {
  itemId: string
  startDate: string
  endDate: string
  startTime: string
  durationValue: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  extraInfo?: string
}

export type CheckoutSessionResponse = {
  url: string
  bookingId: string
  sessionId: string
}

export type AvailabilityCheckResponse = {
  available: boolean
  availableUnits: number
  conflictingBookings?: { startDate: string; endDate: string; reason: string }[]
}

export type PriceCalculation = {
  basePriceCents: number
  vatCents: number
  totalCents: number
  depositCents: number
  currency: string
  vatRate: number
  formatted: {
    base: string
    vat: string
    total: string
    deposit: string
  }
}
