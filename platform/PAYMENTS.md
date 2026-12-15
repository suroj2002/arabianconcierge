# To'lov tizimlari — sozlash va ishga tushirish (`platform/`)

Kod to'liq tayyor: mijoz to'lov usulini tanlaydi (karta/Ziina yoki operator havolasi),
webhook tasdiqlagach slot avtomatik qulflanadi. Sizdan faqat **merchant hisoblar va
kalitlar** qoladi — ularni shu fayldagi tartibda Vercel env'ga qo'yasiz.

## Uch rejim

| Rejim | Qachon ishlaydi | Pul qayerga tushadi | Tasdiq |
|---|---|---|---|
| **A. Stripe / Ziina API** | Operator `payment_mode` = `stripe`/`ziina` yoki mijoz "Pay online" tanlasa va gateway kaliti bor bo'lsa | Platform Stripe hisobi (Connect ulangan operatorlarda — operatorning o'z connected hisobiga, komissiya ayrilgach) / Ziina hisobiga | Imzolangan webhook → `confirm_booking_payment` |
| **B. Operator payment link** | Operator `/admin`da o'z Ziina/Tap/Moyasar havolasini bergan, mijoz shu usulni tanlagan | Operatorning o'z banki | 15 daqiqalik hold + Telegram 1-klik "Bank SMS keldi" tugmasi (anti-fake) |
| **C. Demo/sandbox** | Na gateway, na link bor pitch rejimi | — (hech narsa undirilmaydi) | — |

Mijoz tanlovi `BookingModal`da chiqadi: gateway kaliti bo'lsa "Pay online now",
link bo'lsa operator havolasi. Kalit bo'lmasa tanlov yashirin, eski oqim ishlaydi.

## 1. Stripe (karta / Apple Pay)

1. [dashboard.stripe.com](https://dashboard.stripe.com) → Developers → API keys:
   `STRIPE_SECRET_KEY` (platform hisobi, `sk_live_...`), ixtiyoriy `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
2. Developers → Webhooks → Add endpoint:
   - URL: `https://SIZNING-DOMENI/api/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.expired`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `account.updated`
   - Signing secret (`whsec_...`) → `STRIPE_WEBHOOK_SECRET`.
3. Test: test kalitlar bilan `4242 4242 4242 4242` karta → bron `deposit_paid` bo'lishi kerak.
   **Webhook imzosi xato bo'lsa slot umuman qulflanmaydi** (ataylab shunday — soxta "to'ladim"dan himoya).
4. Jonli rejim: live kalitlar + live webhook endpoint qo'shing, test kartalar bilan tasdiqlamang.

### Stripe Connect (har operator o'z hisobiga pul olishi uchun)

Platform egasi sifatida pulni o'zingiz yig'ib, operatorlarga qo'lda to'lashingiz ham bo'ladi
(oddiy rejim). Avtomatik bo'lishini xohlasa: operator `/admin` → "Connect Stripe Account"
tugmasi Express onboardingni ochadi; tugagach `account.updated` webhook
`stripe_onboarding_complete` ni belgilaydi. Keyingi depozitlar `transfer_data` bilan
operator hisobiga boradi, `operators.commission_rate` foizi platformada qoladi.
**Eslatma:** Connect eventlari uchun xuddi shu webhook URL'ni Connect webhook endpoint
sifatida ham ro'yxatdan o'tkazing (Stripe Dashboard → Connect → Webhooks).

## 2. Ziina UAE (AED — BAA mahalliy to'lovlari)

1. [ziina.com](https://ziina.com) merchant hisob + API token (kattalashtirilgan scope:
   payment intents yaratish + webhooks yozish).
   `ZIINA_API_KEY` ga token; `ZIINA_TEST_MODE=true` bilan test to'lovlari (haqiqiy pul yechilmaydi,
   [test kartalar](https://docs.ziina.com/test-cards)).
2. Webhook ro'yxatdan o'tkazish (token bilan bir marta):
   `POST https://api-v2.ziina.com/api/webhook`
   body: `{ "url": "https://SIZNING-DOMENI/api/ziina/webhook", "secret": "<KUCHLI-YASHIRIN-TIZMA>" }`.
   Shu secret → `ZIINA_WEBHOOK_SECRET`. Ziina har webhookda `X-Hmac-Signature`
   (raw body HMAC-SHA256 hex) yuboradi; kod uni timing-safe tekshiradi.
3. Kod intentga `operation_id = booking UUID` va 30 daqiqalik `expiry` yuboradi —
   webhook shu orqali bronni topadi, summa (`amount`) depozitga mosligini ham tekshiradi.

## 3. Telegram anti-fake qalqoni (Rejim B uchun)

`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (platform egasi), `TELEGRAM_VERIFY_SECRET`
(uzun random). Operator o'z `telegram_chat_id` sini `/admin`da kiritadi.
Tugmalar HMAC tokenli: `GET /api/telegram/verify?booking_id=...&action=confirm|reject&token=...`.

## 4. Hold muddati — Cron

Vercel Cron soatiga `GET /api/cron/expire-holds` ni chaqiradi (`vercel.json`da tayyor).
`CRON_SECRET` env majburiy (Vercel uni `Authorization: Bearer` bilan yuboradi).
To'lanmagan 15/30 daqiqalik holdlar bekor bo'lib, slot qayta sotuvga chiqadi.
Eslatma: kalendar tekshiruvi (`check_availability`) muddati o'tgan holdni baribir
hisobga olmaydi — cron faqat tozalaydi va admin statistikasini tartibga soladi.

## 5. Refundlar

- Admin panelda to'langan bronda **"Refund Deposit"** tugmasi bor.
- Stripe to'lovlar: avval Stripe API refund (idempotent), keyin slot bo'shatiladi.
  Refund muvaffaqiyatsiz bo'lsa booking o'zgarmaydi.
- Ziina / payment-link to'lovlar: pulni Ziina dashboard/bank orqali qaytarasiz,
  paneldagi tugma bronni `refunded` deb belgilab slotni bo'shatadi.

## 6. Go-live checklist

- [ ] `GEMINI_API_KEY`, `NEXT_PUBLIC_APP_URL` (real domen)
- [ ] Supabase: `supabase/schema.sql` run + `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- [ ] Stripe live key + webhook (imzolar Dashboardda "succeeded" bo'lsin)
- [ ] Ziina token + HMAC secret + webhook URL (test mode `false`)
- [ ] Telegram bot + `TELEGRAM_VERIFY_SECRET`, operator chat id'lar
- [ ] `CRON_SECRET` + Vercel redeploy (cron avtomatik ulanadi)
- [ ] Har bir operator: `/admin`da payment_mode, payment link, WhatsApp, Telegram id
- [ ] Birinchi test: 1 AED emas — real eng kichik bron bilan to'liq oqim sinovi
      (to'lov sahifasi → webhook → `deposit_paid` → Telegram xabari → success sahifasi "paid")

## Muammo bo'lsa

| Belgisi | Sabab |
|---|---|
| To'lov o'tdi, bron "pending" qolmoqda | Webhook yetib kelmagan/imzo xato. Dashboard → Webhooks → event logini ko'ring. `STRIPE_WEBHOOK_SECRET` / `ZIINA_WEBHOOK_SECRET` mosligini tekshiring. |
| "Payment provider is temporarily unavailable" | Gateway API xato (kalit noto'g'ri/test mode farqi). Bron `failed` bo'ladi, mijozga link/WA fallback chiqadi. |
| "Online payment is not configured" | Na Stripe, na Ziina kaliti, na operator linki bor. Env'ni to'ldirib redeploy qiling. |
| Summa mos kelmadi (audit log) | `payment_amount_mismatch` yoziladi, bron tasdiqlanmaydi — qo'lda tekshiring. |
