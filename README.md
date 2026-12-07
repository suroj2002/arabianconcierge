# GCC Luxury 4-in-1 Concierge Platform (V3)

Bitta domen ostida **4 ta mustaqil VIP nisha** (`chauffeur`, `yacht`, `rental`, `stays`) × **5 ta Ko'rfaz bozori** (`dubai`, `riyadh`, `jeddah`, `doha`, `muscat`) × **3 ta til** (`EN / RU / AR RTL`) + **Jonli Dengiz Ovoz Atmosferasi** + **3D/AR Showroom** + **Qulflangan Gemini AI Concierge**.

## 1. Vercel'ga Joylash (Tavsiya etiladi — Haqiqiy AI bilan)
1. Loyihani GitHub'ga yuklang va [vercel.com](https://vercel.com) orqali import qiling (yoki `vercel` CLI bilan deploy qiling).
2. [aistudio.google.com](https://aistudio.google.com) dan bepul **Gemini API Key** oling.
3. Vercel → Project Settings → **Environment Variables** ga `GEMINI_API_KEY` qo'shib redeploy qiling.
4. Endi `/api/chat` orqali saytdagi AI Concierge 100% jonli va faqat sayt katalogi/narxlari doirasida javob beradi.

## 2. Mijozga Havola Tayyorlash (`?setup=1`)
Telefonda brauzerdan `https://sizning-domeningiz.com/?setup=1` ga kiring:
- Davlatni (`dubai`, `riyadh`, `jeddah`, `doha`, `muscat`) tanlang
- Nishani (`chauffeur`, `yacht`, `rental`, `stays`) tanlang
- Mijoz kompaniyasi nomi va WhatsApp raqamini kiriting
- Tayyor **toza brend havolasi** va `+7` raqamdan bloklanmasdan yozish uchun **1- va 2-qadam WhatsApp xabarlari** darhol chiqadi.

## 3. 3D (.glb) Modellarni Qo'shish
- Sketchfab / Fab.com / CGTrader'dan `.glb` model yuklab oling va `gltf.report` orqali `2–4 MB` gacha siqing.
- `public/models/` papkasiga joylang yoki saytdagi **3D Showroom → Load Custom .GLB** orqali darhol jonli AR/3D sinab ko'ring.
