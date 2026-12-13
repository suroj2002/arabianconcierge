# Arabian Concierge — Jonli B2B Bron va Daromadni Himoyalash Tizimi (`platform/`)

Bu Next.js 14 + Supabase + Gemini 3 Flash tizimi GCC (Dubay, Riyod, Jidda, Doha, Maskat) dagi lyuks operatorlarning **3 ta eng og'riqli muammosini** hal qiladi:
1. **Band yoki tungi paytda yozgan tayyor mijozlarni yo'qotmaslik** (30 soniyalik 20% depozit slot-lock + issiq lidlarni Telegramga tutib olish).
2. **Pul to'lamay vaqt oladigan so'rovchilarni filtrlash** (`Gemini 3 Flash` AI-konsyerj faqat tasdiqlangan katalog va bo'sh vaqt bo'yicha javob beradi).
3. **Soxta to'lov cheki (fake PDF/screenshot) firibgarligidan 100% himoya** (to'lov Surojning hisobiga emas, to'g'ridan-to'g'ri operatorning o'z bankiga / to'lov havolasiga tushadi).

---

## 1. Ikki Xil To'lov va Anti-Fake Himoya Arxitekturasi

### Rejim A — 100% Avtomatik API + Webhook (`Stripe` yoki `Ziina UAE`)
- Operator o'zining `Ziina UAE` yoki `Stripe` API kalitini ulaydi.
- Mijoz 20% depozitni to'lagan zahoti bank/provayder serverga imzolangan (`HMAC`) webhook yuboradi (`/api/stripe/webhook` yoki `/api/ziina/webhook`).
- Kalendar atomik ravishda `LOCKED` holatiga o'tadi va operatorning Telegramiga mijozning WhatsApp tugmasi bilan tayyor tasdiq boradi.

### Rejim B — Operatorning O'z To'lov Havolasi + 15 Daqiqalik Hold + Telegram 1-Click SMS Qalqoni (BAA kompaniyasisiz darhol ishlaydi!)
- Operatorning tayyor to'lov havolasi (`https://pay.ziina.com/...`, `Tap`, `Moyasar`) `?paylink=` orqali yoki `/admin` panelida biriktiriladi.
- Mijoz formani to'ldirib tugmani bosganda:
  1. Slot **15 daqiqaga vaqtincha ushlab turiladi** (`awaiting_verification`, 15 daqiqada to'lanmasa avtomatik bo'shaydi).
  2. Mijozga operatorning rasmiy to'lov havolasi ochiladi.
  3. Operatorning Telegramiga **ogohlantirish** boradi: *"Skrinshotga ISHONMANG! Haqiqiy Bank / Ziina SMS tushganini tekshiring"* va ostida 2 ta kriptografik (`HMAC`) himoyalangan tugma chiqadi:
     - `[✅ Bank SMS Verified — Lock Slot]` → 1 bosishda kalendarni qulflaydi va mijozning WhatsApp'iga tayyor vaucher yuborish tugmasini ochadi.
     - `[❌ Not Received — Release]` → soxta yoki to'lanmagan holdni bekor qilib, yaxta/mashinani darhol sotuvga qaytaradi.

### Rejim C — Jonli Tizim Testi (Operatorlarga Sotish / Pitch Rejimi)
- Hech qanday kalit ulanmasdan turib ham `?setup=1` orqali operator brendi nomiga havola yaratib yuborganingizda, operatorning o'zi `"Reserve Slot"` tugmasini bosib sinab ko'rishi mumkin:
  - Tanlangan yaxta yoki mashina sahifaning o'zida darhol **`Reserved / Locked · #REF`** holatiga o'tadi.
  - Burchakdagi **AI-Konsyerj** o'sha zahoti bu model band bo'lganini biladi va keyingi mijozga boshqa bo'sh modelni tavsiya qiladi!

---

## 2. Ishga Tushirish va Sozlash

1. `.env.example` faylidan `.env.local` nusxa oling va kerakli kalitlarni kiriting:
   - `GEMINI_API_KEY` va `GEMINI_MODEL=gemini-3-flash-preview`
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_VERIFY_SECRET`
   - Ko'p operatorli baza kerak bo'lganda: Supabase SQL Editor'da `supabase/schema.sql` ni ishga tushiring va `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` ni kiriting.
2. Yig'ish va tekshirish:
   ```bash
   npm install
   npm run build
   npm run start
   ```
3. **5 soniyalik Outreach Havola Generatori (faqat siz uchun):**
   - Sayt manziliga `/?setup=1` qo'shib oching (`https://.../yacht?setup=1`).
   - Bozor (`Dubai`, `Riyadh`, `Jeddah`, `Doha`, `Muscat`), Nisha (`yacht`, `chauffeur`, `rental`, `stays`), Til (`EN / RU / AR`), Brend nomi, WhatsApp va ixtiyoriy `Payment Link` kiriting.
   - `+7` raqamingiz bloklanmasligi uchun **Step 1 (havolasiz xabar)** ni yuboring; operator `"Send"` degach **Step 2 (jonli tizim havolasi)** ni yuboring.
