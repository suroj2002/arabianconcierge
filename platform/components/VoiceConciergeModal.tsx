'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Mic, MicOff, PhoneCall, Send, Sparkles, Volume2, X } from 'lucide-react'
import type { MarketId, NicheId } from '@/lib/types/database'
import type { CatalogItemView } from '@/lib/catalog-fallback'
import type { ChatHistoryEntry } from './BookingModal'
import { t, type Lang } from '@/lib/i18n-ui'
import { loadSandboxState, saveSandboxState, type VoiceTierId } from '@/lib/sandbox-store'
import { getActiveTrialContext, trackTrialStep } from '@/lib/trial-client'

const VOICE_SUB_BY_NICHE: Record<NicheId, Record<Lang, string>> = {
  yacht: {
    en: 'Ask about marina departure, captain & crew, hourly packages, or 20% deposit lock.',
    ru: 'Спросите про выход из марины, капитана и экипаж, почасовые пакеты или депозит 20%.',
    ar: 'اسأل عن الإبحار من المرسى، القبطان والطاقم، الباقات بالساعة أو تثبيت الموعد بعربون \u206620%\u2069.',
  },
  chauffeur: {
    en: 'Ask about airport pickup, VIP transfers, hourly/point-to-point packages, or 20% deposit lock.',
    ru: 'Спросите про встречу в аэропорту, VIP-трансферы, пакеты по городу или депозит 20%.',
    ar: 'اسأل عن استقبال المطار، التوصيل VIP، الباقات بالساعة أو تثبيت الموعد بعربون \u206620%\u2069.',
  },
  rental: {
    en: 'Ask about live supercar availability, daily rates, hotel/airport delivery, or 20% deposit lock.',
    ru: 'Спросите про наличие суперкаров, суточные тарифы, подачу к отелю/в аэропорт или депозит 20%.',
    ar: 'اسأل عن توفر السيارات الخارقة، الأسعار اليومية، التوصيل للفندق/المطار أو عربون \u206620%\u2069.',
  },
  stays: {
    en: 'Ask about beachfront villas & penthouses, nightly rates, check-in & concierge, or 20% deposit lock.',
    ru: 'Спросите про виллы у моря и пентхаусы, тарифы за ночь, заезд/консьержа или депозит 20%.',
    ar: 'اسأل عن الفلل الشاطئية والبنتهاوس، السعر لليلة، تسجيل الدخول والكونسيرج أو عربون \u206620%\u2069.',
  },
}

function formatSpokenModelName(raw: string, lang: Lang): string {
  let out = raw
    .replace(/S[\s-]?680(\s*Class)?/gi, lang === 'ru' ? 'Майбах Эс 680' : lang === 'ar' ? 'مايباخ إس 680' : 'Maybach S 680')
    .replace(/S[\s-]?621(\.\s*Class)?/gi, lang === 'ru' ? 'Майбах Эс 680' : 'Maybach S 680')
    .replace(/G[\s-]?63/gi, lang === 'ru' ? 'Джи 63' : 'G 63')
    .replace(/(\d+)\s*ft\b/gi, (_, n) => (lang === 'ru' ? `${n} футов` : lang === 'ar' ? `${n} قدم` : `${n}-foot`))
    .replace(/(\d+)\s*BR\b/gi, (_, n) => (lang === 'ru' ? `${n} спальни` : lang === 'ar' ? `${n} غرف` : `${n}-bedroom`))
  return out
}

interface VoiceConciergeModalProps {
  lang: Lang
  niche: NicheId
  market: MarketId
  brandName: string
  phonePlaceholder: string
  flagshipName: string
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  totalCents: number
  depositCents: number
  items?: CatalogItemView[]
  durations?: Array<{ value: string; label: Record<Lang, string>; mult: number }>
  unitLabel?: string
  operatorId?: string
  lockedItemIds: string[]
  messages: ChatHistoryEntry[]
  onMessagesChange: (updater: (prev: ChatHistoryEntry[]) => ChatHistoryEntry[]) => void
  onReserveNow: () => void
  onClose: () => void
}

export default function VoiceConciergeModal({
  lang,
  niche,
  market,
  brandName,
  phonePlaceholder,
  flagshipName,
  currency,
  totalCents,
  depositCents,
  items = [],
  durations = [],
  unitLabel = '',
  operatorId,
  lockedItemIds,
  messages,
  onMessagesChange,
  onReserveNow,
  onClose,
}: VoiceConciergeModalProps) {
  const [activeTab, setActiveTab] = useState<'live' | 'callback'>('live')
  const [voiceTier, setVoiceTier] = useState<VoiceTierId>('vip')
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [vapiActive, setVapiActive] = useState(false)
  const [vapiConnecting, setVapiConnecting] = useState(false)
  const [vapiSeconds, setVapiSeconds] = useState(0)
  const [voiceError, setVoiceError] = useState('')
  const [vapiConfig, setVapiConfig] = useState<{
    enabled: boolean
    balanceExhausted: boolean
    parallelLocked?: boolean
    isTrial?: boolean
    remainingSeconds?: number
    maxDurationSeconds: number
    publicKey: string
    assistantId: string
  }>({
    enabled: false,
    balanceExhausted: false,
    maxDurationSeconds: 240,
    publicKey: '',
    assistantId: '',
  })
  const vapiRef = useRef<any>(null)
  const vapiTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const vapiConnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const trialCallIdRef = useRef<string | null>(null)
  const [textInput, setTextInput] = useState('')
  const [sessionId] = useState(() => `wv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`)
  const startedAtRef = useRef<number>(Date.now())
  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    setVoiceTier(loadSandboxState().voiceTier)
    const trialCtx = getActiveTrialContext()
    const cfgUrl = trialCtx
      ? `/api/public/vapi-config?trial=${encodeURIComponent(trialCtx.trialId)}&tsig=${encodeURIComponent(trialCtx.tsig)}`
      : '/api/public/vapi-config'
    fetch(cfgUrl, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.parallelLocked) {
          setVapiConfig({
            enabled: false,
            balanceExhausted: false,
            parallelLocked: true,
            isTrial: Boolean(d?.isTrial),
            remainingSeconds: Number(d?.remainingSeconds || 0),
            maxDurationSeconds: 0,
            publicKey: '',
            assistantId: '',
          })
        } else if (d?.balanceExhausted) {
          setVapiConfig({
            enabled: false,
            balanceExhausted: true,
            isTrial: Boolean(d?.isTrial),
            remainingSeconds: 0,
            maxDurationSeconds: 0,
            publicKey: '',
            assistantId: '',
          })
        } else if (d?.enabled && d?.publicKey && d?.assistantId) {
          setVapiConfig({
            enabled: true,
            balanceExhausted: false,
            isTrial: Boolean(d?.isTrial),
            remainingSeconds: Number(d?.remainingSeconds || 0),
            maxDurationSeconds: Number(d.maxDurationSeconds || 240),
            publicKey: d.publicKey,
            assistantId: d.assistantId,
          })
        }
      })
      .catch(() => {})
  }, [])

  // Callback form state
  const [cbName, setCbName] = useState('')
  const [cbPhone, setCbPhone] = useState('')
  const [cbSubmitting, setCbSubmitting] = useState(false)
  const [cbDone, setCbDone] = useState(false)
  const [cbCountdown, setCbCountdown] = useState(15)
  const [cbError, setCbError] = useState('')

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.()
      } catch {}
      try {
        vapiRef.current?.stop?.()
      } catch {}
      if (vapiTimerRef.current) clearInterval(vapiTimerRef.current)
      if (vapiConnectTimeoutRef.current) clearTimeout(vapiConnectTimeoutRef.current)
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  useEffect(() => {
    if (!cbDone || cbCountdown <= 0) return
    const timer = setTimeout(() => setCbCountdown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(timer)
  }, [cbDone, cbCountdown])

  function speakAloud(replyText: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(replyText)
      const targetPrefix = lang === 'ru' ? 'ru' : lang === 'ar' ? 'ar' : 'en'
      utter.lang = lang === 'ru' ? 'ru-RU' : lang === 'ar' ? 'ar-SA' : 'en-US'
      const voices = window.speechSynthesis.getVoices()
      const matched =
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix) && /natural|google|premium|male|daniel|tarik|yuri/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix))
      if (matched) utter.voice = matched
      utter.rate = 1.02
      utter.onstart = () => setSpeaking(true)
      utter.onend = () => setSpeaking(false)
      utter.onerror = () => setSpeaking(false)
      window.speechSynthesis.speak(utter)
    } catch {
      setSpeaking(false)
    }
  }

  async function logSessionToAdmin(updatedHistory: ChatHistoryEntry[]) {
    const turns = updatedHistory
      .filter((m, idx) => !(idx === 0 && m.role === 'assistant'))
      .map((m, idx) => ({
        speaker: m.role === 'user' ? 'client' : 'ai',
        text: m.text,
        time: `00:${String(Math.min(59, idx * 7 + 3)).padStart(2, '0')}`,
      }))
    if (turns.length < 2) return
    const durationSec = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000))
    fetch('/api/public/voice-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'web_voice_log',
        sessionId,
        lang,
        itemName: flagshipName,
        currency,
        totalCents,
        depositCents,
        durationSec,
        transcript: turns,
      }),
    }).catch(() => {})
  }

  async function sendVoiceTurn(userText: string) {
    const clean = userText.trim()
    if (!clean || thinking) return

    setTextInput('')
    const historySnapshot = [
      ...messages.slice(-8).map((m) => ({ role: m.role, text: m.text.slice(0, 600) })),
    ]
    const withUser: ChatHistoryEntry[] = [...messages, { role: 'user', text: clean }]
    onMessagesChange(() => withUser)
    setThinking(true)

    try {
      const sb = loadSandboxState()
      const enabledUpsells = (sb.upsellsByNiche[niche] || [])
        .filter((u) => u.enabled)
        .map((u) => `${u.name[lang]} (${u.priceLabel})`)
        .join('; ')
      const customRules = sb.knowledgeRules
        .slice(0, 6)
        .map((r) => `${r.title[lang]}: ${r.body[lang]}`)
        .join(' | ')

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean.slice(0, 280),
          lang,
          operatorId,
          brandName,
          niche,
          market,
          sessionId,
          lockedItemIds,
          allowedUpsells: enabledUpsells || 'none',
          customRules: customRules.slice(0, 1150) || undefined,
          history: historySnapshot,
        }),
      })
      const json = await res.json().catch(() => null)
      const reply = json?.data?.reply || t(lang, 'aiFallback')
      const completeHistory: ChatHistoryEntry[] = [...withUser, { role: 'assistant', text: reply }]
      onMessagesChange(() => completeHistory)
      speakAloud(reply)
      logSessionToAdmin(completeHistory)
    } catch {
      const fallback = t(lang, 'aiNetErr')
      onMessagesChange((prev) => [...prev, { role: 'assistant', text: fallback }])
    } finally {
      setThinking(false)
    }
  }

  async function toggleVapiLiveCall() {
    if (vapiActive || vapiConnecting) {
      try {
        vapiRef.current?.stop?.()
      } catch {}
      if (vapiTimerRef.current) {
        clearInterval(vapiTimerRef.current)
        vapiTimerRef.current = null
      }
      if (vapiConnectTimeoutRef.current) {
        clearTimeout(vapiConnectTimeoutRef.current)
        vapiConnectTimeoutRef.current = null
      }
      setVapiActive(false)
      setVapiConnecting(false)
      setSpeaking(false)
      setListening(false)
      setVoiceError('')
      return
    }

    setVoiceError('')
    setVapiConnecting(true)
    setVapiSeconds(0)
    startedAtRef.current = Date.now()

    // Ensure mobile browser grants microphone access BEFORE opening WebRTC
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true })
        probe.getTracks().forEach((tr) => tr.stop())
      } catch {
        setVapiConnecting(false)
        setVoiceError(
          lang === 'ru'
            ? 'Нет доступа к микрофону. Разрешите микрофон в настройках браузера или напишите ниже.'
            : lang === 'ar'
            ? 'تعذّر الوصول إلى الميكروفون. اسمح بالوصول من إعدادات المتصفح أو اكتب سؤالك بالأسفل.'
            : 'Microphone access denied. Please allow microphone permission or type below.'
        )
        return
      }
    }

    // 10-second safety timeout so mobile browsers never spin forever
    vapiConnectTimeoutRef.current = setTimeout(() => {
      try {
        vapiRef.current?.stop?.()
      } catch {}
      setVapiConnecting(false)
      setVapiActive(false)
      setVoiceError(
        lang === 'ru'
          ? 'Сеть телефона задерживает живой звонок (попробуйте Chrome/Safari или чат ниже).'
          : lang === 'ar'
          ? 'الشبكة أخّرت الاتصال المباشر (جرّب Chrome/Safari أو استخدم المحادثة بالأسفل).'
          : 'Mobile network delayed live audio (try Chrome/Safari or use the chat below).'
      )
    }, 10000)

    try {
      const mod = await import('@vapi-ai/web')
      const VapiClient = mod.default
      const vapi = new VapiClient(vapiConfig.publicKey)
      vapiRef.current = vapi

      vapi.on('call-start', () => {
        if (vapiConnectTimeoutRef.current) {
          clearTimeout(vapiConnectTimeoutRef.current)
          vapiConnectTimeoutRef.current = null
        }
        setVoiceError('')
        setVapiConnecting(false)
        setVapiActive(true)
        setListening(true)
        vapiTimerRef.current = setInterval(() => {
          setVapiSeconds((s) => s + 1)
        }, 1000)
      })
      vapi.on('call-end', () => {
        if (vapiConnectTimeoutRef.current) {
          clearTimeout(vapiConnectTimeoutRef.current)
          vapiConnectTimeoutRef.current = null
        }
        if (vapiTimerRef.current) {
          clearInterval(vapiTimerRef.current)
          vapiTimerRef.current = null
        }
        const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        if (elapsedSec >= 4) {
          const usedMinAdd = Math.max(1, Math.ceil(elapsedSec / 60))
          const sb = loadSandboxState()
          saveSandboxState({ ...sb, usedMinutes: sb.usedMinutes + usedMinAdd })
        }
        const trialCtx = getActiveTrialContext()
        if (trialCtx && trialCallIdRef.current) {
          const finishedCallId = trialCallIdRef.current
          trialCallIdRef.current = null
          fetch('/api/public/trial/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'voice_finish',
              trialId: trialCtx.trialId,
              tsig: trialCtx.tsig,
              callId: finishedCallId,
              durationSec: elapsedSec,
            }),
          })
            .then((r) => r.json())
            .then((j) => {
              const left = Number(j?.data?.remainingSec ?? 0)
              setVapiConfig((prev) => ({
                ...prev,
                remainingSeconds: left,
                maxDurationSeconds: Math.min(240, left),
                balanceExhausted: left <= 0,
                enabled: left > 0 ? prev.enabled : false,
              }))
            })
            .catch(() => {})
        }
        setVapiActive(false)
        setVapiConnecting(false)
        setListening(false)
        setSpeaking(false)
      })
      vapi.on('speech-start', () => setSpeaking(true))
      vapi.on('speech-end', () => setSpeaking(false))
      vapi.on('message', (msg: any) => {
        if (msg?.type === 'transcript' && msg?.transcriptType === 'final' && msg?.transcript) {
          const role = msg.role === 'user' ? 'user' : 'assistant'
          onMessagesChange((prev) => {
            const next: ChatHistoryEntry[] = [...prev, { role, text: String(msg.transcript) }]
            if (next.length >= 2) logSessionToAdmin(next)
            return next
          })
        }
      })
      vapi.on('error', () => {
        if (vapiConnectTimeoutRef.current) {
          clearTimeout(vapiConnectTimeoutRef.current)
          vapiConnectTimeoutRef.current = null
        }
        setVapiConnecting(false)
        setVapiActive(false)
        setListening(false)
        setSpeaking(false)
        setVoiceError(
          lang === 'ru'
            ? 'Не удалось подключить звонок. Попробуйте ещё раз или напишите ниже.'
            : lang === 'ar'
            ? 'تعذّر ربط المكالمة. حاول مجدداً أو اكتب سؤالك بالأسفل.'
            : 'Could not connect live audio. Please try again or type below.'
        )
      })

      const sandbox = loadSandboxState()
      const enabledUpsells = (sandbox.upsellsByNiche[niche] || [])
        .filter((u) => u.enabled)
        .map((u) => `${u.name[lang]} (${u.priceLabel})`)
        .join(', ')
      const strictRules = sandbox.knowledgeRules
        .slice(0, 6)
        .map((r) => `${r.title[lang]}: ${r.body[lang]}`)
        .join(' | ')
      const divisor = currency === 'OMR' ? 1000 : 100
      const totalMajor = Math.round(totalCents / divisor)
      const depositMajor = Math.round(depositCents / divisor)

      const fullCatalogSummary =
        items.length > 0
          ? items
              .map((it) => {
                const itDiv = it.currency === 'OMR' ? 1000 : 100
                const baseMaj = Math.round(it.basePriceCents / itDiv)
                const depMaj = Math.round(baseMaj * (1 + it.vatRate) * 0.2)
                const colorStatus = it.variants
                  .map((v) => {
                    const isLocked = v.status !== 'available' || lockedItemIds.includes(`${it.id}:${v.id}`)
                    return `${v.label[lang]} (${isLocked ? 'BOOKED' : 'OPEN'})`
                  })
                  .join(', ')
                return `- ${formatSpokenModelName(it.name, lang)}: ${baseMaj.toLocaleString()} ${it.currency} ${unitLabel} (20% deposit ~${depMaj.toLocaleString()} ${it.currency}) | Colors/Units: ${colorStatus}`
              })
              .join('\n')
          : `- ${formatSpokenModelName(flagshipName, lang)}: ${totalMajor.toLocaleString()} ${currency}`

      const packagesSummary =
        durations.length > 0
          ? durations.map((d) => `${d.label[lang]} (x${d.mult})`).join(' | ')
          : 'Standard packages'

      const spokenFlagship = formatSpokenModelName(flagshipName, lang)
      const langNames: Record<Lang, string> = {
        en: 'English',
        ru: 'Russian (Русский)',
        ar: 'Arabic (العربية)',
      }
      const firstMessages: Record<Lang, string> = {
        en: `Welcome to ${brandName}. I am your private VIP concierge. How may I assist you with ${spokenFlagship} or any model in our fleet today?`,
        ru: `Здравствуйте! Вы позвонили в ${brandName}. Я ваш персональный VIP-консьерж. Подсказать наличие и стоимость по ${spokenFlagship} или другим моделям нашего флота?`,
        ar: `أهلاً بك في ${brandName}. أنا مساعدك الشخصي لخدمة كبار الشخصيات. كيف يمكنني مساعدتك اليوم بخصوص ${spokenFlagship} أو بقية أسطولنا؟`,
      }

      const selectedVoiceConfig =
        voiceTier === 'eco'
          ? {
              provider: 'vapi',
              voiceId: 'Elliot',
              version: '2',
              language: 'auto',
            }
          : {
              provider: '11labs',
              voiceId: 'EXAVITQu4vr4xnSDxMaL',
              model: 'eleven_flash_v2_5',
              stability: 0.45,
              similarityBoost: 0.8,
            }

      const assistantOverrides: any = {
        firstMessage: firstMessages[lang],
        silenceTimeoutSeconds: 30,
        maxDurationSeconds: vapiConfig.maxDurationSeconds || 240,
        transcriber: {
          provider: 'soniox',
          model: 'stt-rt-v5',
          languages: ['en', 'ru', 'ar'],
          fallbackPlan: { autoFallback: { enabled: true } },
        },
        voice: selectedVoiceConfig,
        model: {
          provider: 'vapi',
          model: 'sapien',
          messages: [
            {
              role: 'system',
              content:
                `You are the 24/7 private VIP voice concierge for ${brandName} in ${market}. ` +
                `Speak warmly, naturally, and concisely like a real Five-Star concierge. Pronounce model numbers clearly (for example Maybach S 680, 85 feet / 85 футов). ` +
                `LANGUAGE CONTROL (ENGLISH, RUSSIAN, ARABIC ONLY): ` +
                `Start in ${langNames[lang]}. ` +
                `If the caller explicitly asks to switch to English, Russian, or Arabic — OR speaks a clear full sentence in one of those three languages — immediately switch to that language, briefly acknowledge, and stay in it. ` +
                `Do NOT switch languages on short filler words like "alo", "ok", "yes", or numbers. NEVER use any language outside English, Russian, and Arabic.\n\n` +
                `FULL VERIFIED FLEET & LIVE AVAILABILITY:\n${fullCatalogSummary}\n\n` +
                `PACKAGES & DISCOUNTS:\n${packagesSummary}\n\n` +
                `MANDATORY VAT & PRICING RULE:\n` +
                `- ${market === 'doha' ? 'Doha is 0% tax-free (VAT = 0%).' : market === 'riyadh' || market === 'jeddah' ? 'KSA VAT is 15% added on top of the package subtotal.' : 'Local VAT is 5% added on top of the package subtotal.'}\n` +
                `- ALWAYS clearly distinguish the pre-VAT subtotal and the final VAT-inclusive total (for example: "6,336 AED plus 5% VAT equals 6,653 AED total").\n` +
                `- NEVER call a pre-VAT discounted figure "the total". Always compute and state the exact VAT-inclusive total before quoting the 20% deposit.\n\n` +
                `APPROVED ADD-ONS (offer ONLY these, NEVER mention disabled services): ${enabledUpsells || 'none'}.\n` +
                `STRICT POLICIES: ${strictRules || '20% refundable deposit locks any open slot; free cancellation 24h prior.'}\n` +
                `Keep every spoken turn short (1–2 sentences) and never invent unlisted prices or services.`,
            },
          ],
        },
        variableValues: {
          brandName,
          flagshipName,
          market,
          lang,
          currency,
          total_cents: totalCents,
          deposit_cents: depositCents,
          priceContext: `${totalMajor.toLocaleString()} ${currency} (20% deposit: ${depositMajor.toLocaleString()} ${currency})`,
          allowedUpsells: enabledUpsells || 'none',
          trialId: getActiveTrialContext()?.trialId || '',
          tsig: getActiveTrialContext()?.tsig || '',
        },
      }
      const activeTrial = getActiveTrialContext()
      if (activeTrial) {
        const cid = `tv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        trialCallIdRef.current = cid
        const lockRes = await fetch('/api/public/trial/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'voice_lock',
            trialId: activeTrial.trialId,
            tsig: activeTrial.tsig,
            callId: cid,
          }),
        })
        if (!lockRes.ok) {
          trialCallIdRef.current = null
          setVapiConnecting(false)
          setVoiceError(
            lockRes.status === 409
              ? 'Trial call is currently active in another tab or expired (0:00).'
              : 'Trial voice limit reached (0:00).'
          )
          return
        }
      }
      await vapi.start(vapiConfig.assistantId, assistantOverrides)
    } catch {
      setVapiConnecting(false)
      setVapiActive(false)
      if (!vapiConfig.balanceExhausted) {
        toggleMicrophoneFallback()
      }
    }
  }

  function toggleMicrophone() {
    if (vapiConfig.parallelLocked) {
      setVoiceError('Trial voice call is already active in another window.')
      return
    }
    if (vapiConfig.balanceExhausted) {
      setVoiceError(
        lang === 'ru'
          ? 'Голосовой баланс AI сейчас равен 0 минут. Пожалуйста, используйте текстовый чат ниже или оформите бронь напрямую.'
          : lang === 'ar'
          ? 'رصيد الدقائق الصوتية للذكاء الاصطناعي حالياً 0. يرجى استخدام المحادثة النصية أدناه أو الحجز مباشرة.'
          : 'Live Voice AI balance is currently at 0 minutes. Please type your question below or reserve your slot directly.'
      )
      return
    }
    if (vapiConfig.enabled) {
      void toggleVapiLiveCall()
      return
    }
    toggleMicrophoneFallback()
  }

  function toggleMicrophoneFallback() {
    if (listening) {
      try {
        recognitionRef.current?.stop?.()
      } catch {}
      setListening(false)
      return
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
    }

    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null

    if (!SpeechRec) {
      // Graceful fallback on browsers without Web Speech Recognition: send top quick voice query
      sendVoiceTurn(t(lang, 'aiQuick1'))
      return
    }

    try {
      const rec = new SpeechRec()
      rec.lang = lang === 'ru' ? 'ru-RU' : lang === 'ar' ? 'ar-AE' : 'en-US'
      rec.interimResults = false
      rec.maxAlternatives = 1
      rec.onstart = () => setListening(true)
      rec.onend = () => setListening(false)
      rec.onerror = () => setListening(false)
      rec.onresult = (ev: any) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || ''
        if (transcript.trim()) {
          sendVoiceTurn(transcript)
        }
      }
      recognitionRef.current = rec
      rec.start()
    } catch {
      setListening(false)
    }
  }

  async function submitCallbackRequest(e: React.FormEvent) {
    e.preventDefault()
    setCbError('')
    const digits = cbPhone.replace(/\D/g, '')
    if (digits.length < 7) {
      setCbError(t(lang, 'errInvalidPhone'))
      return
    }
    setCbSubmitting(true)
    try {
      const res = await fetch('/api/public/voice-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'callback_request',
          trialId: getActiveTrialContext()?.trialId || undefined,
          tsig: getActiveTrialContext()?.tsig || undefined,
          customerName: cbName.trim() || 'VIP Guest',
          customerPhone: cbPhone.trim(),
          lang,
          itemName: flagshipName,
          currency,
          totalCents,
          depositCents,
        }),
      })
      const cbJson = await res.json().catch(() => null)
      if (!res.ok) {
        setCbError(cbJson?.error || t(lang, 'errInvalidPhone'))
        return
      }
      setCbDone(true)
      setCbCountdown(15)
    } catch {
      setCbError(t(lang, 'errNetwork'))
    } finally {
      setCbSubmitting(false)
    }
  }

  const lastAssistantMsg =
    [...messages].reverse().find((m) => m.role === 'assistant')?.text || t(lang, 'aiGreeting')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="luxury-modal relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Luxury Top Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--muted)]/60 px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--ring)]">
                <Sparkles size={13} />
                <span>{brandName}</span>
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--card-solid)] px-2.5 py-0.5 text-[10px] font-extrabold">
                {voiceTier === 'eco' ? '⚡ Google Eco AI' : '👑 Ultra-Human VIP'}
              </span>
            </div>
            <h3 className="font-serif-display mt-0.5 text-2xl font-semibold leading-tight">
              {t(lang, 'voiceModalTitle')}
            </h3>
            <p className="mt-0.5 text-xs opacity-75">{VOICE_SUB_BY_NICHE[niche][lang]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="rounded-full border border-[var(--border)] p-2 opacity-80 transition hover:opacity-100"
          >
            <X size={16} />
          </button>
        </div>

        {/* Live Browser Voice AI (Call Me tab hidden until phone line is connected) */}
        {true ? (
          <div className="space-y-4 overflow-y-auto p-5">
            {/* Glowing Liquid-Gold Voice Orb */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--muted)]/40 px-4 py-6 text-center">
              <button
                type="button"
                onClick={toggleMicrophone}
                className={
                  'orb-pulse relative flex h-24 w-24 items-center justify-center rounded-full transition ' +
                  (vapiActive || listening
                    ? 'bg-rose-500 text-white'
                    : vapiConnecting
                    ? 'bg-amber-500 text-white'
                    : 'btn-gold-luxury')
                }
              >
                {vapiActive || listening ? <MicOff size={32} /> : speaking ? <Volume2 size={32} /> : <Mic size={32} />}
              </button>

              {/* Animated Waveform Equalizer */}
              <div className="mt-4 flex h-6 items-center justify-center gap-1.5">
                {[0.1, 0.25, 0.05, 0.35, 0.18, 0.3, 0.12].map((delay, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: `${delay}s` }}
                    className={
                      'w-1 rounded-full bg-[var(--ring)] transition-all ' +
                      (vapiActive || listening || speaking || thinking ? 'wave-bar h-6' : 'h-1.5 opacity-45')
                    }
                  />
                ))}
              </div>

              <p className="mt-2 text-xs font-bold tracking-wide text-[var(--ring)]">
                {vapiConnecting
                  ? lang === 'ru' ? 'Подключение живого звонка…' : lang === 'ar' ? 'جارٍ الاتصال المباشر…' : 'Connecting live voice call…'
                  : vapiActive
                  ? `${lang === 'ru' ? 'В эфире' : lang === 'ar' ? 'مكالمة مباشرة' : 'Live call'} · ${String(Math.floor(vapiSeconds / 60)).padStart(2, '0')}:${String(vapiSeconds % 60).padStart(2, '0')} / 04:00`
                  : listening
                  ? t(lang, 'voiceListening')
                  : speaking
                  ? t(lang, 'voiceSpeaking')
                  : thinking
                  ? '•••'
                  : t(lang, 'voiceTapToSpeak')}
              </p>
              <p className="mt-1 max-w-sm text-[11px] opacity-75">{VOICE_SUB_BY_NICHE[niche][lang]}</p>
              <p className="mt-1.5 max-w-sm text-[10px] opacity-55">
                {lang === 'ru'
                  ? 'Нажимая на микрофон, вы соглашаетесь на работу с AI-ассистентом и запись разговора для контроля качества бронирования.'
                  : lang === 'ar'
                  ? 'بالضغط على الميكروفون، فإنك توافق على التحدث مع المساعد الصوتي الذكي وتسجيل المكالمة لضمان دقة الحجز.'
                  : 'By starting a call, you consent to AI voice assistance and call recording for booking accuracy.'}
              </p>
              {vapiConfig.isTrial && !vapiConfig.balanceExhausted && typeof vapiConfig.remainingSeconds === 'number' && (
                <p className="mt-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-0.5 text-[10px] font-bold text-emerald-700">
                  {lang === 'ru'
                    ? `Остаток пробного времени: ${Math.floor(vapiConfig.remainingSeconds / 60)}:${String(vapiConfig.remainingSeconds % 60).padStart(2, '0')}`
                    : lang === 'ar'
                    ? `الوقت المتبقي للتجربة: ${Math.floor(vapiConfig.remainingSeconds / 60)}:${String(vapiConfig.remainingSeconds % 60).padStart(2, '0')}`
                    : `Trial voice time remaining: ${Math.floor(vapiConfig.remainingSeconds / 60)}:${String(vapiConfig.remainingSeconds % 60).padStart(2, '0')}`}
                </p>
              )}
              {vapiConfig.balanceExhausted && (
                <div className="mt-3 w-full space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[11px] font-semibold">
                  <p>
                    {lang === 'ru'
                      ? 'Пробное голосовое время завершено (0:00).'
                      : lang === 'ar'
                      ? 'انتهى رصيد المكالمة الصوتية التجريبية (0:00).'
                      : 'Voice trial minutes have expired (0:00).'}
                  </p>
                  <a
                    href={`/book-demo?lang=${lang}`}
                    className="btn-gold-luxury inline-block rounded-full px-4 py-1.5 text-[10px] font-extrabold uppercase text-white"
                  >
                    {lang === 'ru'
                      ? 'Заказать полное подключение'
                      : lang === 'ar'
                      ? 'اطلب التفعيل الكامل'
                      : 'Request Full Setup'}
                  </a>
                </div>
              )}
              {voiceError && (
                <div className="mt-3 w-full rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
                  {voiceError}
                </div>
              )}
            </div>

            {/* Latest Spoken AI Answer Box */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-3.5 text-xs leading-relaxed">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ring)]">
                {t(lang, 'aiTitle')}
              </p>
              <p>{lastAssistantMsg}</p>
            </div>

            {/* Quick Voice Chips */}
            <div className="flex flex-wrap gap-1.5">
              {[t(lang, 'aiQuick1'), t(lang, 'aiQuick2'), t(lang, 'aiQuick3')].map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={thinking}
                  onClick={() => sendVoiceTurn(q)}
                  className="rounded-full border border-[var(--border)] bg-[var(--muted)]/70 px-3 py-1.5 text-[11px] font-semibold transition hover:border-[var(--ring)]"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Type-or-Voice Input + Instant Reserve */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendVoiceTurn(textInput)
              }}
              className="flex items-center gap-2"
            >
              <input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={t(lang, 'voiceTypeFallback')}
                className="w-full py-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={thinking || !textInput.trim()}
                aria-label={t(lang, 'aiSend')}
                className="btn-gold-luxury inline-flex shrink-0 items-center justify-center rounded-full p-3 disabled:opacity-50"
              >
                <Send size={14} />
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                onClose()
                onReserveNow()
              }}
              className="w-full rounded-full border border-[var(--ring)] py-3 text-xs font-bold uppercase tracking-wider text-[var(--ring)] transition hover:bg-[var(--ring)]/10"
            >
              {t(lang, 'bookThis')}
            </button>
          </div>
        ) : (
          /* TAB 2: 15-SECOND AI PHONE CALLBACK */
          <div className="p-5">
            {cbDone ? (
              <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
                <CheckCircle2 size={38} className="mx-auto text-emerald-400" />
                <h4 className="font-serif-display text-2xl font-semibold">
                  {t(lang, 'callbackSuccessTitle')}
                </h4>
                <p className="text-xs leading-relaxed opacity-85">{t(lang, 'callbackSuccessSub')}</p>
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-black/30 px-4 py-1.5 font-mono text-sm font-bold text-emerald-300">
                  <PhoneCall size={14} />
                  <bdi dir="ltr">00:{String(cbCountdown).padStart(2, '0')}</bdi>
                </div>
              </div>
            ) : (
              <form onSubmit={submitCallbackRequest} className="space-y-3.5 text-xs">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider opacity-75">
                    {t(lang, 'callbackNameLabel')}
                  </label>
                  <input
                    required
                    value={cbName}
                    onChange={(e) => setCbName(e.target.value)}
                    placeholder={t(lang, 'namePlaceholder')}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider opacity-75">
                    {t(lang, 'callbackPhoneLabel')}
                  </label>
                  <input
                    required
                    dir="ltr"
                    type="tel"
                    value={cbPhone}
                    onChange={(e) => setCbPhone(e.target.value)}
                    placeholder={phonePlaceholder}
                    className="w-full text-left"
                  />
                </div>
                {cbError && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-400">
                    {cbError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={cbSubmitting}
                  className="btn-gold-luxury mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                >
                  <PhoneCall size={15} />
                  <span>{cbSubmitting ? t(lang, 'processing') : t(lang, 'callbackSubmitBtn')}</span>
                </button>
                <p className="text-center text-[10px] leading-snug opacity-60">
                  {lang === 'ru'
                    ? 'Запрашивая звонок, вы соглашаетесь с автоматическим AI-вызовом и записью разговора · '
                    : lang === 'ar'
                    ? 'بطلب الاتصال، فإنك توافق على مكالمة المساعد الذكي وتسجيلها لضمان جودة الخدمة · '
                    : 'By requesting a callback, you consent to an automated AI voice call and recording · '}
                  <a
                    href={`/legal/privacy?lang=${lang}&brand=${encodeURIComponent(brandName)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    {lang === 'ru' ? 'Политика' : lang === 'ar' ? 'الخصوصية' : 'Privacy Policy'}
                  </a>
                </p>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
