'use client'

import type { TrialStepCode } from '@/lib/trial-links-store'
import type { Lang } from '@/lib/types/database'

const TRIAL_SESSION_KEY = 'ac_active_trial_ctx_v1'

export interface ActiveTrialContext {
  trialId: string
  tsig: string
}

export function getActiveTrialContext(): ActiveTrialContext | null {
  if (typeof window === 'undefined') return null
  try {
    const sp = new URLSearchParams(window.location.search)
    const urlTrial = sp.get('trial')?.trim()
    const urlSig = sp.get('tsig')?.trim()
    if (urlTrial && urlSig) {
      const ctx = { trialId: urlTrial, tsig: urlSig }
      window.sessionStorage.setItem(TRIAL_SESSION_KEY, JSON.stringify(ctx))
      return ctx
    }
    const stored = window.sessionStorage.getItem(TRIAL_SESSION_KEY)
    if (stored) {
      const parsed = JSON.parse(stored) as ActiveTrialContext
      if (parsed?.trialId && parsed?.tsig) return parsed
    }
  } catch {}
  return null
}

export function trackTrialStep(
  step: TrialStepCode,
  options?: { detail?: string; lang?: Lang; dwellAddSec?: number; useBeacon?: boolean }
): void {
  const ctx = getActiveTrialContext()
  if (!ctx || typeof window === 'undefined') return

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  const payload = JSON.stringify({
    trialId: ctx.trialId,
    tsig: ctx.tsig,
    step,
    detail: options?.detail,
    device: isMobile ? 'mobile' : 'desktop',
    lang: options?.lang,
    dwellAddSec: options?.dwellAddSec,
  })

  try {
    if (options?.useBeacon && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' })
      navigator.sendBeacon('/api/public/trial/track', blob)
      return
    }
    fetch('/api/public/trial/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: Boolean(options?.useBeacon),
    }).catch(() => {})
  } catch {}
}
