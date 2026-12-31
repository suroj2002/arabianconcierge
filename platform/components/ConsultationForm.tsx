'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Send } from 'lucide-react'
import type { Lang } from '@/lib/types/database'

interface ConsultationFormProps {
  lang: Lang
  defaultPlan?: string
}

const FORM_COPY: Record<
  Lang,
  {
    fullName: string
    companyName: string
    businessEmail: string
    whatsappNumber: string
    industry: string
    country: string
    message: string
    consent: string
    privacyLink: string
    submit: string
    sending: string
    successTitle: string
    successDesc: string
    indOptions: Array<{ value: string; label: string }>
  }
> = {
  en: {
    fullName: 'Full Name',
    companyName: 'Company Name',
    businessEmail: 'Business Email',
    whatsappNumber: 'WhatsApp Number (with country code)',
    industry: 'Industry',
    country: 'Country',
    message: 'Message / Fleet Size & Goals',
    consent: 'I consent to Arabian Concierge storing and contacting me regarding this consultation request.',
    privacyLink: 'Privacy Policy',
    submit: 'Request Free Consultation',
    sending: 'Submitting…',
    successTitle: 'Consultation Request Received',
    successDesc: 'Your enquiry has been recorded. Our team will reach out via WhatsApp or business email.',
    indOptions: [
      { value: 'yacht', label: 'Yacht Charter' },
      { value: 'rental', label: 'Luxury Car Rental' },
      { value: 'chauffeur', label: 'VIP Chauffeur' },
      { value: 'stays', label: 'Luxury Villas & Stays' },
      { value: 'multi', label: 'Multi-Vertical Concierge' },
    ],
  },
  ru: {
    fullName: 'Полное имя',
    companyName: 'Название компании',
    businessEmail: 'Рабочий Email',
    whatsappNumber: 'Номер WhatsApp (с кодом страны)',
    industry: 'Направление',
    country: 'Страна',
    message: 'Комментарий / размер флота и задачи',
    consent: 'Я соглашаюсь на обработку и хранение данных для ответа на этот запрос.',
    privacyLink: 'Политика конфиденциальности',
    submit: 'Запросить бесплатную консультацию',
    sending: 'Отправка…',
    successTitle: 'Заявка на консультацию принята',
    successDesc: 'Ваш запрос сохранён. Мы свяжемся с вами по WhatsApp или рабочему email.',
    indOptions: [
      { value: 'yacht', label: 'Аренда яхт' },
      { value: 'rental', label: 'Аренда суперкаров' },
      { value: 'chauffeur', label: 'VIP-водитель' },
      { value: 'stays', label: 'Виллы и резиденции' },
      { value: 'multi', label: 'Несколько направлений' },
    ],
  },
  ar: {
    fullName: 'الاسم الكامل',
    companyName: 'اسم الشركة',
    businessEmail: 'البريد الإلكتروني للعمل',
    whatsappNumber: 'رقم واتساب (مع رمز الدولة)',
    industry: 'القطاع',
    country: 'الدولة',
    message: 'الرسالة / حجم الأسطول والمتطلبات',
    consent: 'أوافق على حفظ بياناتي والتواصل معي بخصوص طلب الاستشارة هذا.',
    privacyLink: 'سياسة الخصوصية',
    submit: 'اطلب استشارة مجانية',
    sending: 'جارٍ الإرسال…',
    successTitle: 'تم استلام طلب الاستشارة بنجاح',
    successDesc: 'تم تسجيل طلبك وسيتواصل فريقنا معك عبر واتساب أو البريد الإلكتروني.',
    indOptions: [
      { value: 'yacht', label: 'تأجير اليخوت' },
      { value: 'rental', label: 'تأجير السيارات الفاخرة' },
      { value: 'chauffeur', label: 'سائق خاص VIP' },
      { value: 'stays', label: 'الفلل والإقامات الفاخرة' },
      { value: 'multi', label: 'أكثر من قطاع' },
    ],
  },
}

export default function ConsultationForm({ lang, defaultPlan = '' }: ConsultationFormProps) {
  const L = FORM_COPY[lang]
  const [form, setForm] = useState({
    fullName: '',
    companyName: '',
    businessEmail: '',
    whatsappNumber: '',
    industry: 'yacht',
    country: 'UAE',
    message: '',
    planInterest: defaultPlan,
    consentAccepted: false,
    websiteHoneypot: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submittedId, setSubmittedId] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!form.consentAccepted) {
      setError('Please accept the consent checkbox before submitting.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/public/consultation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        setError(json?.error || 'Could not submit consultation request. Please check your inputs.')
        return
      }
      setSubmittedId(String(json.data?.id || 'accepted'))
    } catch {
      setError('Network error while submitting request. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submittedId) {
    return (
      <div className="luxury-card space-y-3 p-6 text-center sm:p-8">
        <CheckCircle2 size={38} className="mx-auto text-emerald-600" />
        <h3 className="font-serif-display text-2xl font-semibold">{L.successTitle}</h3>
        <p className="text-xs leading-relaxed opacity-80 sm:text-sm">{L.successDesc}</p>
        <p className="font-mono text-[11px] opacity-65">Ref: {submittedId}</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="luxury-card space-y-4 p-6 text-xs sm:p-8">
      {/* Honeypot for spam protection */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.websiteHoneypot}
        onChange={(e) => setForm({ ...form, websiteHoneypot: e.target.value })}
        className="hidden"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.fullName} *</span>
          <input
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="w-full"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.companyName} *</span>
          <input
            required
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            className="w-full"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.businessEmail} *</span>
          <input
            required
            type="email"
            dir="ltr"
            value={form.businessEmail}
            onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
            className="w-full text-left"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.whatsappNumber} *</span>
          <input
            required
            type="tel"
            dir="ltr"
            placeholder="+971 50 000 0000"
            value={form.whatsappNumber}
            onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
            className="w-full text-left"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.industry} *</span>
          <select
            value={form.industry}
            onChange={(e) => setForm({ ...form, industry: e.target.value })}
            className="w-full"
          >
            {L.indOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.country} *</span>
          <input
            required
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
            className="w-full"
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block font-bold uppercase tracking-wider opacity-75">{L.message}</span>
        <textarea
          rows={3}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className="w-full"
        />
      </label>

      <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-relaxed">
        <input
          type="checkbox"
          required
          checked={form.consentAccepted}
          onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded"
        />
        <span>
          {L.consent}{' '}
          <Link href={`/legal/privacy?lang=${lang}`} className="underline text-[var(--ring)]">
            {L.privacyLink}
          </Link>
        </span>
      </label>

      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-gold-luxury inline-flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-xs font-extrabold uppercase tracking-wider disabled:opacity-50"
      >
        <Send size={14} />
        <span>{submitting ? L.sending : L.submit}</span>
      </button>
    </form>
  )
}
