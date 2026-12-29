'use client'

import { useEffect, useState } from 'react'
import { t, type Lang } from '@/lib/i18n-ui'

type PollState = 'checking' | 'paid' | 'pending' | 'failed'

const PAID_STATUSES = new Set(['paid', 'confirmed', 'deposit_paid', 'full_paid'])
const FAILED_STATUSES = new Set(['failed', 'cancelled', 'refunded'])

/**
 * Polls /api/public/booking/success until the payment webhook lands.
 * Stripe/Ziina redirects can arrive a few seconds before the webhook
 * updates the booking, so the page must not claim success blindly.
 */
export default function BookingStatusPoller({
  bookingId,
  sessionId,
  lang,
}: {
  bookingId: string
  sessionId?: string
  lang: Lang
}) {
  const [state, setState] = useState<PollState>('checking')

  useEffect(() => {
    let cancelled = false
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    async function poll() {
      attempts += 1
      try {
        const qs = new URLSearchParams({ booking_id: bookingId })
        if (sessionId) qs.set('session_id', sessionId)
        const res = await fetch(`/api/public/booking/success?${qs.toString()}`, {
          cache: 'no-store',
        })
        const json = await res.json().catch(() => null)
        const status = String(json?.data?.status || '')
        if (cancelled) return
        if (PAID_STATUSES.has(status)) {
          setState('paid')
          return
        }
        if (FAILED_STATUSES.has(status)) {
          setState('failed')
          return
        }
        setState('pending')
      } catch {
        if (!cancelled) setState('pending')
      }
      if (!cancelled && attempts < 25) {
        timer = setTimeout(poll, 3000)
      }
    }

    void poll()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [bookingId, sessionId])

  const isPaid = state === 'paid'
  const isFailed = state === 'failed'

  return (
    <>
      <div className="text-5xl" aria-hidden>
        {isFailed ? '↩️' : isPaid ? '✅' : '⏳'}
      </div>
      <h1 className="font-serif-display mt-4 text-4xl font-semibold">
        {isFailed
          ? t(lang, 'cancelTitle')
          : isPaid
          ? t(lang, 'successTitle')
          : t(lang, 'successPendingTitle')}
      </h1>
      <p className="mt-3 text-sm leading-relaxed opacity-75">
        {isFailed
          ? t(lang, 'cancelDesc')
          : isPaid
          ? t(lang, 'successDesc')
          : `${t(lang, 'successPendingDesc')} ${t(lang, 'successChecking')}`}
      </p>
    </>
  )
}
