import { MARKETS, NICHES, formatLocalPrice } from './data.js';
import { I18N, getFaqs } from './i18n.js';
import { AtmosphereEngine } from './atmosphere.js';
import { LuxurySoundscape } from './soundscape.js';

// Escape HTML strictly to prevent XSS in chat, URLs, and forms
function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOffsetIsoDate(days) {
  return new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
}

function formatShortDate(isoDate, lang) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T12:00:00');
  const locale = lang === 'ru' ? 'ru-RU' : (lang === 'ar' ? 'ar-AE' : 'en-US');
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

// Application State
const state = {
  view: 'hub', // 'hub' or 'niche'
  marketId: 'dubai',
  nicheId: 'chauffeur',
  lang: 'en',
  brand: '',
  whatsapp: '',
  filter: 'all',
  availFilter: 'all',
  selectedItemId: '',
  showroomItemId: '',
  showroomFinish: 'obsidian',
  showroom3dActive: false,
  customGlbUrl: '',
  openFaq: 0,
  chatHistory: [],
  pendingCheckout: null,
  isSetupMode: false
};

// Clone items per session so live availability toggles don't mutate base definitions
let activeItems = [];
let revealObserver = null;
const atmosphere = new AtmosphereEngine(document.getElementById('atmosphere-canvas'));
const soundscape = new LuxurySoundscape();

// Parse URL path & query parameters
function initFromUrl() {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const params = new URLSearchParams(window.location.search);

  const validNiches = Object.keys(NICHES);
  const validMarkets = Object.keys(MARKETS);

  if (validMarkets.includes(params.get('market'))) {
    state.marketId = params.get('market');
  }

  let detectedNiche = null;
  if (validNiches.includes(path)) detectedNiche = path;
  else if (validNiches.includes(params.get('niche'))) detectedNiche = params.get('niche');

  const hasBrand = Boolean(params.get('brand') && params.get('brand').trim());

  if (detectedNiche) {
    state.nicheId = detectedNiche;
    state.view = 'niche';
  } else if (hasBrand) {
    state.nicheId = 'chauffeur';
    state.view = 'niche';
  } else {
    state.view = 'hub';
  }

  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];

  if (['en', 'ru', 'ar'].includes(params.get('lang'))) {
    state.lang = params.get('lang');
  } else {
    state.lang = market.defaultLang || 'en';
  }

  state.brand = hasBrand ? params.get('brand').trim().toUpperCase().slice(0, 42) : niche.defaultBrand;
  const waParam = (params.get('wa') || '').replace(/\D/g, '');
  state.whatsapp = waParam.length >= 7 && waParam.length <= 15 ? waParam : market.defaultPhone;
  state.isSetupMode = params.get('setup') === '1' || params.get('admin') === '1';

  loadNicheItems();

  const dateInput = document.getElementById('f-date');
  if (dateInput) dateInput.value = getOffsetIsoDate(1);
}

function loadNicheItems() {
  const niche = NICHES[state.nicheId];
  activeItems = niche.items.map((item) => {
    let img = item.image;
    // Ensure non-Dubai Stays markets (e.g. Doha, Riyadh, Muscat) use landmark-free coastal/desert luxury imagery
    if (state.nicheId === 'stays' && state.marketId !== 'dubai') {
      if (item.id === 'palm-villa-6br') img = '/images/stays-marina.webp';
      else if (item.id === 'sky-penthouse-4br') img = '/images/stays-desert.webp';
    }
    return {
      ...item,
      image: img,
      returnDate: item.status === 'booked' ? getOffsetIsoDate(item.returnOffsetDays || 1) : ''
    };
  });
  state.selectedItemId = activeItems[0].id;
  state.showroomItemId = activeItems[0].id;
  state.filter = 'all';
  state.availFilter = 'all';
  state.chatHistory = [];
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('opacity-0', 'translate-y-2');
  t.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    t.classList.remove('opacity-100', 'translate-y-0');
    t.classList.add('opacity-0', 'translate-y-2');
  }, 2400);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(I18N[state.lang].toast_copied)).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(I18N[state.lang].toast_copied);
  } catch (_) {}
  document.body.removeChild(ta);
}

// Fail-Safe Scroll Reveal Observer (Never leaves cards invisible or overlapping!)
function observeReveals() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.01, rootMargin: '80px 0px 80px 0px' });
  }
  els.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 120) {
      el.classList.add('is-visible');
    } else if (!el.classList.contains('is-visible')) {
      revealObserver.observe(el);
    }
  });
  // Hard safety guarantee: never allow any element to remain stuck invisible
  clearTimeout(window.__revealSafety);
  window.__revealSafety = setTimeout(() => {
    document.querySelectorAll('.reveal:not(.is-visible)').forEach((el) => el.classList.add('is-visible'));
  }, 450);
}

// Theme & Atmosphere Controller
function applyTheme() {
  const niche = NICHES[state.nicheId];
  document.body.classList.remove('theme-gold', 'theme-carbon', 'theme-ocean', 'theme-bronze');
  if (state.view === 'hub') {
    document.body.classList.add('theme-gold');
    atmosphere.setMode('gold');
  } else {
    document.body.classList.add(niche.themeClass);
    const atmMode = niche.id === 'yacht' ? 'ocean' : (niche.id === 'rental' ? 'carbon' : (niche.id === 'stays' ? 'bronze' : 'gold'));
    atmosphere.setMode(atmMode);
  }
  updateSoundButtonUI();
}

function updateSoundButtonUI() {
  const btn = document.getElementById('sound-toggle-btn');
  const eq = document.getElementById('sound-eq');
  const lbl = document.getElementById('sound-label');
  if (!btn || !eq || !lbl) return;
  const dict = I18N[state.lang];
  const isOcean = state.nicheId === 'yacht' && state.view === 'niche';
  if (soundscape.playing) {
    eq.classList.add('playing');
    btn.classList.add('accent-pill-active');
    btn.classList.remove('accent-pill');
    lbl.textContent = isOcean ? dict.sound_ocean_on : dict.sound_lounge_on;
  } else {
    eq.classList.remove('playing');
    btn.classList.remove('accent-pill-active');
    btn.classList.add('accent-pill');
    lbl.textContent = isOcean ? dict.sound_ocean_off : dict.sound_lounge_off;
  }
}

// Language & Direction Controller
function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  const dict = I18N[state.lang];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (dict[k]) el.textContent = dict[k];
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    const active = btn.getAttribute('data-lang') === state.lang;
    btn.className = active
      ? 'lang-btn px-2.5 py-1 rounded-full accent-pill-active font-bold transition'
      : 'lang-btn px-2.5 py-1 rounded-full text-stone-400 hover:text-white transition';
  });
}

// Studio Showcase Hub (shown only at root "/" without brand/niche params)
function renderHub() {
  const hubSection = document.getElementById('studio-hub');
  const nicheShell = document.getElementById('niche-shell');
  const mainNav = document.getElementById('main-nav');
  const navBook = document.getElementById('nav-book-btn');
  const mobBtn = document.getElementById('mobile-menu-btn');
  const hubGenWrap = document.getElementById('hub-gen-wrap');

  if (state.view === 'hub') {
    hubSection.classList.remove('hidden');
    nicheShell.classList.add('hidden');
    if (mainNav) mainNav.classList.add('lg:hidden');
    if (navBook) navBook.classList.add('hidden');
    if (mobBtn) mobBtn.classList.add('hidden');
    if (hubGenWrap) hubGenWrap.classList.toggle('hidden', !state.isSetupMode);
    document.getElementById('brand-name-header').textContent = 'ARABIAN CONCIERGE';
    document.getElementById('brand-monogram').textContent = 'A';
    document.getElementById('brand-sub-header').textContent =
      state.lang === 'ar' ? 'دبي · الرياض · جدة · الدوحة · مسقط' : (state.lang === 'ru' ? 'ДУБАЙ · ЭР-РИЯД · ДЖИДДА · ДОХА · МАСКАТ' : 'DUBAI · RIYADH · JEDDAH · DOHA · MUSCAT');
    document.title = state.lang === 'ar'
      ? 'Arabian Concierge — منصة الحجز الفاخر 4 في 1'
      : (state.lang === 'ru' ? 'Arabian Concierge — VIP-платформа 4-в-1' : 'Arabian Concierge — 4-in-1 VIP Luxury Suite');
    const cards = [
      { id: 'chauffeur', market: 'dubai', title: { en: 'VIP Chauffeur & Umrah', ru: 'VIP Водитель и Трансфер', ar: 'سائق خاص وتوصيل العمرة' }, tag: { en: 'Obsidian & Liquid Gold', ru: 'Обсидиан и Жидкое Золото', ar: 'الذهب السائل والأوبسيديان' }, img: '/images/hero-maybach.webp', desc: { en: 'Dubai, Riyadh & Jeddah airport/intercity executive fleet with live schedule.', ru: 'Дубай, Эр-Рияд и Джидда: флагманские авто с водителем 24/7.', ar: 'دبي، الرياض وجدة: أسطول فاخر مع سائق وتتبع حي للرحلات.' } },
      { id: 'yacht', market: 'dubai', title: { en: 'VIP Yacht & Marine', ru: 'Яхты и Морские Круизы', ar: 'يخوت فاخرة ورحلات بحرية' }, tag: { en: 'Living Ocean + Wave Audio', ru: 'Океан + Живой шум волн', ar: 'محيط حي + صوت الأمواج' }, img: '/images/yacht-hero.webp', desc: { en: 'Bioluminescent deep-sea theme with live ocean wave soundscape & 3D deck view.', ru: 'Атмосфера океана, живой шум волн, 3D-обзор и мгновенная бронь.', ar: 'تصميم بحري ساحر مع صوت أمواج البحر الحي وعرض ثلاثي الأبعاد.' } },
      { id: 'rental', market: 'dubai', title: { en: 'Supercar & Exotic Rental', ru: 'Прокат Суперкаров', ar: 'تأجير سيارات رياضية' }, tag: { en: 'Carbon & Racing Gold', ru: 'Карбон и Гоночное Золото', ar: 'كاربون وذهب رياضي' }, img: '/images/rental-hero.webp', desc: { en: 'Self-drive Lamborghini & Rolls-Royce with multi-day discount calculator.', ru: 'Lamborghini и Rolls-Royce с доставкой за 30 мин и авто-калькулятором.', ar: 'لامبورغيني ورولز رويس مع توصيل خلال 30 دقيقة وحاسبة خصومات.' } },
      { id: 'stays', market: 'doha', title: { en: 'Luxury Villas & Hotels', ru: 'Виллы и Пентхаусы', ar: 'فلل فاخرة وبنتهاوس' }, tag: { en: 'Royal Bronze & Pearl', ru: 'Королевская Бронза', ar: 'برونز ملكي ولؤلؤ' }, img: '/images/stays-marina.webp', desc: { en: 'Private beachfront infinity-pool villas & penthouses with direct booking.', ru: 'Приватные виллы с бассейном и пентхаусы без комиссий агрегаторов.', ar: 'فلل شاطئية بمسبح خاص وأجنحة فندقية بحجز مباشر فوري.' } }
    ];
    const dict = I18N[state.lang];
    document.getElementById('hub-cards').innerHTML = cards.map((c) => `
      <article class="luxury-card rounded-3xl overflow-hidden flex flex-col group cursor-pointer" data-launch-niche="${c.id}" data-launch-market="${c.market}">
        <div class="relative aspect-[16/10] overflow-hidden bg-black">
          <img src="${c.img}" alt="${esc(c.title[state.lang])}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" loading="lazy" />
          <span class="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[10px] uppercase tracking-wider accent-text font-semibold">${esc(c.tag[state.lang])}</span>
        </div>
        <div class="p-6 flex-1 flex flex-col justify-between gap-4">
          <div>
            <h3 class="font-editorial text-2xl font-semibold text-white">${esc(c.title[state.lang])}</h3>
            <p class="text-xs text-stone-400 mt-2 leading-relaxed">${esc(c.desc[state.lang])}</p>
          </div>
          <div class="inline-flex items-center gap-2 text-xs uppercase tracking-wider font-bold accent-text">
            <span>${esc(dict.hub_launch)}</span>
            <i data-lucide="arrow-up-right" class="w-4 h-4 rtl-flip"></i>
          </div>
        </div>
      </article>
    `).join('');
  } else {
    hubSection.classList.add('hidden');
    nicheShell.classList.remove('hidden');
    if (mainNav) mainNav.classList.remove('lg:hidden');
    if (navBook) navBook.classList.remove('hidden');
    if (mobBtn) mobBtn.classList.remove('hidden');
  }
}

// Render Brand, Hero, Services, Collection, 3D Showroom, FAQ, Footer
function renderNicheView() {
  if (state.view !== 'niche') return;
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const dict = I18N[state.lang];

  // Brand & Header
  document.getElementById('brand-name-header').textContent = state.brand;
  document.getElementById('brand-name-footer').textContent = state.brand;
  document.getElementById('brand-monogram').textContent = (state.brand[0] || 'V').toUpperCase();
  document.getElementById('brand-sub-header').textContent = market.sub[state.lang];
  document.getElementById('footer-phone').textContent = '+' + state.whatsapp;
  document.getElementById('footer-addr').textContent = market.marina[state.lang];
  document.getElementById('footer-copy').textContent = `© 2026 ${state.brand}. ${dict.footer_rights}`;
  document.getElementById('wa-popup-brand').textContent = `${state.brand} AI · 24/7`;
  document.title = `${state.brand} — ${market.city[state.lang]} VIP Concierge`;

  // Payment badges in footer
  document.getElementById('footer-pay-badges').innerHTML = market.payBadges
    .map((b) => `<span class="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] text-stone-300 font-medium">${esc(b)}</span>`)
    .join('');

  // Hero (use neutral landmark-free hero for non-Dubai Stays)
  const heroImg = document.getElementById('hero-bg-img');
  const resolvedHero = (state.nicheId === 'stays' && state.marketId !== 'dubai') ? '/images/stays-marina.webp' : niche.heroImage;
  if (heroImg.getAttribute('src') !== resolvedHero) heroImg.src = resolvedHero;
  document.getElementById('hero-eyebrow-text').textContent = `${niche.badge[state.lang]} · ${market.city[state.lang]}`;
  document.getElementById('hero-title-text').textContent = niche.heroTitle[state.lang];
  document.getElementById('hero-sub-text').textContent = niche.heroSub[state.lang];

  // Services 4-column grid
  document.getElementById('services-grid').innerHTML = niche.services.map((s, idx) => `
    <div class="luxury-card rounded-2xl p-6 space-y-4 cursor-pointer service-card reveal ${idx % 2 === 0 ? 'reveal-left' : 'reveal-right'}" style="transition-delay:${idx * 70}ms">
      <div class="w-11 h-11 rounded-xl accent-pill flex items-center justify-center">
        <i data-lucide="${s.icon}" class="w-5 h-5"></i>
      </div>
      <div>
        <h3 class="font-editorial text-2xl font-semibold text-white">${esc(s[state.lang][0])}</h3>
        <p class="text-xs text-stone-400 mt-2 leading-relaxed">${esc(s[state.lang][1])}</p>
      </div>
    </div>
  `).join('');

  // Category Filters
  document.getElementById('fleet-filters').innerHTML = niche.categories.map((cat) => {
    const active = state.filter === cat.id;
    return `<button type="button" data-filter="${cat.id}" class="fleet-filter-btn px-4 py-2 rounded-full text-xs uppercase tracking-wider font-semibold transition ${active ? 'accent-pill-active' : 'bg-white/5 border border-white/10 text-stone-300 hover:border-white/30'}">${esc(cat[state.lang])}</button>`;
  }).join('');

  renderFleetGrid();
  renderShowroom();
  renderFaqs();
  populateBookingSelects();
}

function renderFleetGrid() {
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const dict = I18N[state.lang];

  const availCount = activeItems.filter((i) => i.status === 'available').length;
  const bookedCount = activeItems.filter((i) => i.status === 'booked').length;

  document.getElementById('live-avail-count').textContent =
    state.lang === 'ru' ? `${availCount} свободно сейчас` : (state.lang === 'ar' ? `${availCount} متاح الآن` : `${availCount} Available Now`);
  document.getElementById('live-booked-count').textContent =
    state.lang === 'ru' ? `${bookedCount} сейчас в брони` : (state.lang === 'ar' ? `${bookedCount} محجوز حالياً` : `${bookedCount} Reserved`);

  document.querySelectorAll('.avail-filter-btn').forEach((btn) => {
    const active = btn.getAttribute('data-avail') === state.availFilter;
    btn.className = active
      ? 'avail-filter-btn px-3 py-1 rounded-full text-[11px] font-bold accent-pill-active transition'
      : 'avail-filter-btn px-3 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-stone-400 hover:text-white transition';
  });

  let items = state.filter === 'all' ? activeItems : activeItems.filter((i) => i.category === state.filter);
  if (state.availFilter !== 'all') {
    items = items.filter((i) => i.status === state.availFilter);
  }

  document.getElementById('fleet-grid').innerHTML = items.map((item, idx) => {
    const localP = formatLocalPrice(item.baseUsd, market);
    const isAvail = item.status === 'available';
    const retLabel = isAvail ? '' : `${formatShortDate(item.returnDate, state.lang)}, ${item.returnTime || '18:00'}`;

    const statusBadge = isAvail
      ? `<span class="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-emerald-950/85 backdrop-blur-md border border-emerald-400/50 text-[10px] font-bold text-emerald-300 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>${esc(dict.badge_avail)} (${item.unitsLeft || 1} ${esc(dict.badge_left)})</span>`
      : `<span class="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-rose-950/85 backdrop-blur-md border border-rose-400/50 text-[10px] font-bold text-rose-200 flex items-center gap-1"><i data-lucide="clock" class="w-3 h-3"></i>${esc(dict.badge_booked)} ${esc(retLabel)}</span>`;

    const noteBlock = isAvail
      ? `<div class="mt-2 text-[11px] text-emerald-300/90 flex items-center gap-1.5"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 shrink-0"></i><span>${esc(item.note[state.lang])}</span></div>`
      : `<div class="mt-2 p-2 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-200 space-y-0.5"><div class="font-semibold">${esc(dict.next_free)} ${esc(formatShortDate(item.returnDate, state.lang))}, ${esc(item.nextFreeTime || '18:30')}</div><div class="text-[10px] text-stone-400 truncate">${esc(item.note[state.lang])}</div></div>`;

    return `
      <article class="luxury-card rounded-2xl overflow-hidden flex flex-col group reveal ${idx % 2 === 0 ? 'reveal-left' : 'reveal-right'}" style="transition-delay:${idx * 75}ms">
        <div class="relative aspect-[16/10] overflow-hidden bg-black">
          <img src="${item.image}" alt="${esc(item.name)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500 ${isAvail ? '' : 'grayscale-[25%]'}" loading="lazy" />
          <span class="absolute bottom-3 start-3 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-[10px] uppercase tracking-wider accent-text font-semibold">${esc(item.tag[state.lang])}</span>
          ${statusBadge}
        </div>
        <div class="p-5 flex-1 flex flex-col justify-between gap-3">
          <div>
            <h3 class="font-editorial text-2xl font-semibold text-white">${esc(item.name)}</h3>
            <p class="text-xs text-stone-400 mt-1">${esc(item.specs[state.lang])}</p>
            <div class="mt-2.5 text-sm font-bold accent-text"><bdi dir="ltr">${esc(localP.text)}</bdi> <span class="text-[11px] font-normal text-stone-400">${esc(niche.unitLabel[state.lang])}</span></div>
            ${noteBlock}
          </div>
          <div class="grid grid-cols-3 gap-1.5 pt-3 border-t border-white/10">
            <button type="button" data-action="details" data-id="${item.id}" class="py-2 px-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-stone-200 text-[11px] font-semibold transition">${esc(dict.btn_details)}</button>
            <button type="button" data-action="3d" data-id="${item.id}" class="py-2 px-2 rounded-full accent-pill text-[11px] font-semibold transition">${esc(dict.btn_3d)}</button>
            <button type="button" data-action="book" data-id="${item.id}" class="accent-btn py-2 px-2 rounded-full text-[11px] font-bold transition">${esc(isAvail ? dict.btn_book : dict.btn_prebook)}</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// Interactive 3D & 360° Showroom (Supports real .glb <model-viewer> + AR + Drag-to-Rotate Orbital Preview)
const FINISHES = [
  { id: 'obsidian', name: { en: 'Obsidian Black', ru: 'Чёрный обсидиан', ar: 'أسود أوبسيديان' }, swatch: '#181a20', filter: 'contrast(1.06) brightness(0.95)', glow: 'rgba(229,195,122,0.22)' },
  { id: 'gold', name: { en: 'Champagne Gold', ru: 'Золото шампань', ar: 'ذهبي شامبين' }, swatch: '#d4af6a', filter: 'sepia(0.24) saturate(1.25) brightness(1.03)', glow: 'rgba(229,195,122,0.38)' },
  { id: 'pearl', name: { en: 'Pearl Ivory', ru: 'Жемчужно-белый', ar: 'أبيض لؤلؤي' }, swatch: '#e7e5e4', filter: 'brightness(1.12) contrast(1.04)', glow: 'rgba(255,255,255,0.28)' },
  { id: 'ocean', name: { en: 'Sapphire Aqua', ru: 'Сапфировый аква', ar: 'أزرق ياقوتي' }, swatch: '#22d3ee', filter: 'hue-rotate(15deg) saturate(1.3) brightness(1.02)', glow: 'rgba(56,226,232,0.36)' }
];

function renderShowroom() {
  const item = activeItems.find((i) => i.id === state.showroomItemId) || activeItems[0];
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const localP = formatLocalPrice(item.baseUsd, market);
  const finish = FINISHES.find((f) => f.id === state.showroomFinish) || FINISHES[0];

  // Model selector pills
  document.getElementById('showroom-models').innerHTML = activeItems.map((i) => {
    const active = i.id === item.id;
    return `<button type="button" data-sr-id="${i.id}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${active ? 'accent-pill-active' : 'bg-white/5 border border-white/10 text-stone-300 hover:border-white/30'}">${esc(i.name)}</button>`;
  }).join('');

  // Hide car paint swatches on Stays/Villas niche
  const finishWrap = document.getElementById('showroom-finish-wrap');
  if (finishWrap) finishWrap.classList.toggle('hidden', state.nicheId === 'stays');

  // Finish swatches
  document.getElementById('showroom-swatches').innerHTML = FINISHES.map((f) => {
    const active = f.id === finish.id;
    return `<button type="button" data-finish="${f.id}" title="${esc(f.name[state.lang])}" class="w-7 h-7 rounded-full border-2 transition ${active ? 'scale-110 border-white shadow-lg' : 'border-white/25 opacity-80 hover:opacity-100'}" style="background:${f.swatch}"></button>`;
  }).join('');

  document.getElementById('sr-title').textContent = item.name;
  document.getElementById('sr-specs').textContent = item.specs[state.lang];
  document.getElementById('sr-price').innerHTML = `<bdi dir="ltr">${esc(localP.text)}</bdi> <span class="text-xs font-normal text-stone-400">${esc(niche.unitLabel[state.lang])}</span>`;

  const glbWrap = document.getElementById('glb-upload-wrap');
  if (glbWrap) glbWrap.classList.toggle('hidden', !state.isSetupMode);

  const stage = document.getElementById('showroom-stage');
  const launchLbl = state.lang === 'ar'
    ? 'تشغيل العرض ثلاثي الأبعاد 360° الحقيقي'
    : (state.lang === 'ru' ? 'Запустить живой 3D обзор 360°' : 'Launch Live 360° 3D Model');
  const loadingLbl = state.lang === 'ar'
    ? 'جارٍ تحميل المجسم ثلاثي الأبعاد...'
    : (state.lang === 'ru' ? 'Загрузка 3D-модели 360°...' : 'Loading 360° 3D Model...');
  const backPhotoLbl = state.lang === 'ar'
    ? 'العودة لصورة HD'
    : (state.lang === 'ru' ? 'Вернуться к фото HD' : 'Back to HD Photo');

  if (state.customGlbUrl) {
    stage.innerHTML = `
      <model-viewer
        src="${esc(state.customGlbUrl)}"
        alt="${esc(item.name)} 3D Model"
        auto-rotate
        camera-controls
        ar
        ar-modes="webxr scene-viewer quick-look"
        shadow-intensity="1.2"
        exposure="1.05"
        environment-image="neutral"
        class="w-full h-full">
      </model-viewer>
    `;
  } else if (state.showroom3dActive && item.sketchfabId) {
    stage.innerHTML = `
      <div class="relative w-full h-full bg-black">
        <div id="iframe-3d-loader" class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#090b10]/95 backdrop-blur-md transition-opacity duration-500">
          <div class="spinner-ring"></div>
          <div class="text-xs font-medium text-stone-300">${esc(loadingLbl)}</div>
        </div>
        <iframe
          id="sketchfab-3d-iframe"
          title="${esc(item.name)} 3D 360 Viewer"
          src="https://sketchfab.com/models/${encodeURIComponent(item.sketchfabId)}/embed?autostart=1&autospin=0.25&ui_theme=dark&ui_infos=0&ui_watermark=0&ui_help=0&ui_settings=0&ui_vr=0"
          frameborder="0"
          allow="autoplay; fullscreen; xr-spatial-tracking"
          allowfullscreen
          class="w-full h-full">
        </iframe>
        <button type="button" id="toggle-3d-off" class="absolute top-3 end-3 z-20 px-3.5 py-1.5 rounded-full bg-black/80 hover:bg-black border border-white/20 text-white text-[11px] font-semibold backdrop-blur-md transition">
          ${esc(backPhotoLbl)}
        </button>
      </div>
    `;
    const loader = document.getElementById('iframe-3d-loader');
    const iframe = document.getElementById('sketchfab-3d-iframe');
    const hideLoader = () => {
      if (!loader) return;
      loader.classList.add('opacity-0', 'pointer-events-none');
      setTimeout(() => { if (loader) loader.remove(); }, 500);
    };
    if (iframe) iframe.addEventListener('load', hideLoader);
    setTimeout(hideLoader, 3500);
    const offBtn = document.getElementById('toggle-3d-off');
    if (offBtn) offBtn.addEventListener('click', () => { state.showroom3dActive = false; renderShowroom(); if (window.lucide) window.lucide.createIcons(); });
  } else {
    stage.innerHTML = `
      <div id="orbital-box" class="relative w-full h-full flex items-center justify-center select-none overflow-hidden" style="background:radial-gradient(circle at 50% 50%, ${finish.glow} 0%, rgba(0,0,0,0.72) 72%);">
        <img id="orbital-img" src="${item.image}" alt="${esc(item.name)}" draggable="false"
          class="w-[90%] max-h-[340px] object-cover rounded-2xl shadow-2xl border border-white/15 transition duration-300"
          style="filter:${finish.filter};" />
        <button type="button" id="launch-3d-btn" class="absolute inset-0 m-auto w-fit h-fit px-6 py-3.5 rounded-full accent-btn text-xs uppercase tracking-wider font-bold inline-flex items-center gap-2 shadow-2xl">
          <i data-lucide="rotate-3d" class="w-4 h-4"></i>
          <span>${esc(launchLbl)}</span>
        </button>
      </div>
    `;
    const launchBtn = document.getElementById('launch-3d-btn');
    if (launchBtn) launchBtn.addEventListener('click', () => { state.showroom3dActive = true; renderShowroom(); });
  }
}

function bindOrbitalDrag() {
  const box = document.getElementById('orbital-box');
  const img = document.getElementById('orbital-img');
  if (!box || !img) return;
  let dragging = false;
  let startX = 0, startY = 0, rotY = 0, rotX = 0;

  const update = () => {
    img.style.transform = `rotateY(${rotY}deg) rotateX(${rotX}deg) scale(1.03)`;
  };

  box.addEventListener('pointerdown', (e) => {
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    rotY = Math.max(-24, Math.min(24, (e.clientX - startX) * 0.14));
    rotX = Math.max(-14, Math.min(14, -(e.clientY - startY) * 0.1));
    update();
  });
  const reset = () => {
    dragging = false;
    rotY = 0;
    rotX = 0;
    img.style.transform = 'rotateY(0deg) rotateX(0deg) scale(1)';
  };
  box.addEventListener('pointerup', reset);
  box.addEventListener('pointercancel', reset);
}

// FAQ Accordion
function renderFaqs() {
  const faqs = getFaqs(MARKETS[state.marketId], state.nicheId);
  document.getElementById('faq-list').innerHTML = faqs.map((f, idx) => {
    const isOpen = state.openFaq === idx;
    return `
      <div class="luxury-card rounded-2xl overflow-hidden reveal ${idx % 2 === 0 ? 'reveal-left' : 'reveal-right'}">
        <button type="button" data-faq="${idx}" class="w-full px-6 py-4 text-start flex items-center justify-between gap-4 hover:bg-white/[0.02] transition">
          <span class="font-medium text-sm sm:text-base text-white">${esc(f.q[state.lang])}</span>
          <i data-lucide="${isOpen ? 'minus' : 'plus'}" class="w-4 h-4 accent-text shrink-0"></i>
        </button>
        <div class="${isOpen ? 'block' : 'hidden'} px-6 pb-5 text-xs sm:text-sm text-stone-400 leading-relaxed border-t border-white/5 pt-3">
          ${esc(f.a[state.lang])}
        </div>
      </div>
    `;
  }).join('');
}

// Booking Modal Selects & Dynamic Price Calculator (100% localized in AR/RU/EN!)
function populateBookingSelects() {
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];

  const itemSel = document.getElementById('f-item');
  itemSel.innerHTML = activeItems.map((i) => {
    const p = formatLocalPrice(i.baseUsd, market);
    return `<option value="${i.id}" ${i.id === state.selectedItemId ? 'selected' : ''}>${esc(i.name)} (${esc(p.text)})</option>`;
  }).join('');

  const durSel = document.getElementById('f-duration');
  durSel.innerHTML = niche.durations[state.lang].map((d, idx) =>
    `<option value="${d.value}" data-mult="${d.mult}" ${idx === 1 ? 'selected' : ''}>${esc(d.label)}</option>`
  ).join('');

  const areaSel = document.getElementById('f-area');
  areaSel.innerHTML = market.areas[state.lang].map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');

  const paySel = document.getElementById('f-payment');
  paySel.innerHTML = market.payments[state.lang].map((p) => `<option value="${p.value}">${esc(p.label)}</option>`).join('');

  const extra = niche.extraField[state.lang];
  document.getElementById('f-extra-label').textContent = extra.label;
  document.getElementById('f-extra').placeholder = extra.placeholder;
  document.getElementById('f-name').placeholder =
    state.lang === 'ar' ? 'الشيخ منصور / أحمد' : (state.lang === 'ru' ? 'Алексей / Тимур' : 'Alex Morgan');
  document.getElementById('f-phone').placeholder = market.phonePlaceholder || '+971 50 123 4567';

  updatePriceCalculator();
}

function updatePriceCalculator() {
  const market = MARKETS[state.marketId];
  const itemId = document.getElementById('f-item').value;
  const durSel = document.getElementById('f-duration');
  const mult = parseFloat(durSel.options[durSel.selectedIndex]?.getAttribute('data-mult') || '1');
  const item = activeItems.find((i) => i.id === itemId) || activeItems[0];

  const baseLocal = formatLocalPrice(item.baseUsd * mult, market).amount;
  const totalLocal = Math.round(baseLocal * (1 + market.vat));
  const totalUsd = Math.round(totalLocal / market.usdRate);
  const depLocal = Math.round(totalLocal * 0.2);
  const depUsd = Math.round(depLocal / market.usdRate);

  document.getElementById('calc-vat-label').textContent = `${I18N[state.lang].calc_base} (${market.vatLabel[state.lang]})`;
  document.getElementById('calc-total-val').innerHTML = `<bdi dir="ltr">${esc(totalLocal.toLocaleString())} ${esc(market.currency)} ($${esc(totalUsd.toLocaleString())})</bdi>`;
  document.getElementById('calc-deposit-val').innerHTML = `<bdi dir="ltr">${esc(depLocal.toLocaleString())} ${esc(market.currency)} ($${esc(depUsd.toLocaleString())})</bdi>`;

  const noticeBox = document.getElementById('form-booked-notice');
  const noticeText = document.getElementById('form-booked-notice-text');
  if (item.status === 'booked') {
    const retStr = `${formatShortDate(item.returnDate, state.lang)}, ${item.returnTime || '18:00'}`;
    const freeStr = item.nextFreeTime || '18:30';
    if (state.lang === 'ru') noticeText.textContent = `Сейчас занято до ${retStr}. Доступно для предброни с ${freeStr}.`;
    else if (state.lang === 'ar') noticeText.textContent = `محجوز حالياً حتى ${retStr}. متاح للحجز المسبق ابتداءً من ${freeStr}.`;
    else noticeText.textContent = `Currently reserved until ${retStr}. Pre-booking available from ${freeStr}.`;
    noticeBox.classList.remove('hidden');
  } else {
    noticeBox.classList.add('hidden');
  }

  return { totalLocal, totalUsd, depLocal, depUsd, item, market };
}

function openDetailsModal(id) {
  const item = activeItems.find((i) => i.id === id) || activeItems[0];
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const dict = I18N[state.lang];
  const localP = formatLocalPrice(item.baseUsd, market);
  state.selectedItemId = item.id;

  document.getElementById('det-img').src = item.image;
  document.getElementById('det-cat').textContent = item.tag[state.lang];
  document.getElementById('det-name').textContent = item.name;
  document.getElementById('det-specs').textContent = item.specs[state.lang];
  document.getElementById('det-price').innerHTML = `<bdi dir="ltr">${esc(localP.text)}</bdi>`;
  document.getElementById('det-unit').textContent = niche.unitLabel[state.lang];
  document.getElementById('det-amenities').innerHTML = item.amenities[state.lang]
    .map((a) => `<div class="flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-current accent-text shrink-0"></span><span>${esc(a)}</span></div>`)
    .join('');

  const box = document.getElementById('det-status-box');
  if (item.status === 'available') {
    box.className = 'p-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 text-xs text-emerald-200 flex items-center justify-between gap-2';
    box.innerHTML = `<span class="font-semibold">${esc(dict.badge_avail)} (${item.unitsLeft || 1} ${esc(dict.badge_left)})</span><span class="text-[11px]">${esc(item.note[state.lang])}</span>`;
  } else {
    box.className = 'p-3 rounded-xl border border-amber-400/35 bg-amber-500/10 text-xs text-amber-200 flex items-center justify-between gap-2';
    box.innerHTML = `<span class="font-semibold">${esc(dict.badge_booked)} ${esc(formatShortDate(item.returnDate, state.lang))}, ${esc(item.returnTime)}</span><span class="text-[11px]">${esc(dict.next_free)} ${esc(item.nextFreeTime)}</span>`;
  }

  const detWaMsg = state.lang === 'ar'
    ? `مرحباً ${state.brand}! أرغب في حجز ${item.name} في ${market.city.ar}.`
    : (state.lang === 'ru'
      ? `Здравствуйте, ${state.brand}! Хочу забронировать ${item.name} в ${market.city.ru}.`
      : `Hello ${state.brand}! I would like to reserve ${item.name} in ${market.city.en}.`);
  document.getElementById('det-wa-btn').href = `https://wa.me/${state.whatsapp}?text=${encodeURIComponent(detWaMsg)}`;
  toggleModal('details-modal', true);
}

function openBookingModal(itemId) {
  if (itemId) state.selectedItemId = itemId;
  const brandTag = document.getElementById('modal-brand-tag');
  if (brandTag) brandTag.textContent = state.brand;
  populateBookingSelects();
  const item = activeItems.find((i) => i.id === state.selectedItemId) || activeItems[0];
  if (item.status === 'booked' && item.returnDate) {
    document.getElementById('f-date').value = item.returnDate;
    document.getElementById('f-time').value = item.nextFreeTime || '18:30';
  }
  document.getElementById('form-success-box').classList.add('hidden');
  toggleModal('booking-modal', true);
}

function buildReservationSummary(paidRef) {
  const calc = updatePriceCalculator();
  const lang = state.lang;
  const name = document.getElementById('f-name').value.trim() || (lang === 'ar' ? 'ضيف VIP' : (lang === 'ru' ? 'VIP-гость' : 'VIP Guest'));
  const phone = document.getElementById('f-phone').value.trim() || (lang === 'ar' ? 'غير محدد' : (lang === 'ru' ? 'Не указан' : 'Not specified'));
  const durSel = document.getElementById('f-duration');
  const durLabel = durSel.options[durSel.selectedIndex]?.text || '';
  const date = document.getElementById('f-date').value;
  const time = document.getElementById('f-time').value;
  const area = document.getElementById('f-area').value;
  const paySel = document.getElementById('f-payment');
  const payLabel = paySel.options[paySel.selectedIndex]?.text || '';
  const extra = document.getElementById('f-extra').value.trim();

  if (lang === 'ar') {
    const statusLine = paidRef ? `مدفوع ومؤكد (رقم #${paidRef})` : 'طلب حجز بأولوية';
    return [
      `مرحباً ${state.brand}! حجز VIP جديد (${calc.market.city.ar}):`,
      `• الحالة: ${statusLine}`,
      `• الضيف: ${name} (${phone})`,
      `• الاختيار: ${calc.item.name}`,
      `• الباقة: ${durLabel}`,
      `• التاريخ والوقت: ${date} الساعة ${time}`,
      `• الموقع: ${area}`,
      extra ? `• ملاحظات: ${extra}` : null,
      `• الإجمالي التقديري (${calc.market.vatLabel.ar}): ${calc.totalLocal.toLocaleString()} ${calc.market.currency} ($${calc.totalUsd})`,
      `• الدفع: ${payLabel}`
    ].filter(Boolean).join('\n');
  }

  if (lang === 'ru') {
    const statusLine = paidRef ? `ОПЛАЧЕНО И ЗАКРЕПЛЕНО (Ref #${paidRef})` : 'Приоритетная заявка';
    return [
      `Здравствуйте, ${state.brand}! Новая VIP-бронь (${calc.market.city.ru}):`,
      `• Статус: ${statusLine}`,
      `• Гость: ${name} (${phone})`,
      `• Выбор: ${calc.item.name}`,
      `• Тариф: ${durLabel}`,
      `• Дата и время: ${date} в ${time}`,
      `• Локация: ${area}`,
      extra ? `• Пожелания: ${extra}` : null,
      `• Итого (${calc.market.vatLabel.ru}): ${calc.totalLocal.toLocaleString()} ${calc.market.currency} ($${calc.totalUsd})`,
      `• Оплата: ${payLabel}`
    ].filter(Boolean).join('\n');
  }

  const statusLine = paidRef ? `PAID & LOCKED (Ref #${paidRef})` : 'Priority Request';
  return [
    `Hello ${state.brand}! New VIP Booking (${calc.market.city.en}):`,
    `• Status: ${statusLine}`,
    `• Guest: ${name} (${phone})`,
    `• Selection: ${calc.item.name}`,
    `• Package: ${durLabel}`,
    `• Date & Time: ${date} at ${time}`,
    `• Location: ${area}`,
    extra ? `• Notes: ${extra}` : null,
    `• Est. Total (${calc.market.vatLabel.en}): ${calc.totalLocal.toLocaleString()} ${calc.market.currency} ($${calc.totalUsd})`,
    `• Payment: ${payLabel}`
  ].filter(Boolean).join('\n');
}

function toggleModal(id, show) {
  const el = document.getElementById(id);
  if (!el) return;
  if (show) {
    el.classList.remove('hidden');
    el.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
  } else {
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

// Manager Live Dispatch Board
function renderManagerBoard() {
  const box = document.getElementById('manager-fleet-list');
  const dict = I18N[state.lang];
  box.innerHTML = activeItems.map((v) => {
    const isAvail = v.status === 'available';
    return `
      <div class="p-4 rounded-2xl bg-white/[0.03] border ${isAvail ? 'border-emerald-400/25' : 'border-amber-400/30'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="font-semibold text-sm text-white">${esc(v.name)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isAvail ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-200'}">${esc(isAvail ? dict.mgr_avail : dict.mgr_booked)}</span>
          </div>
          <div class="text-[11px] text-stone-400">${esc(v.note[state.lang])}</div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input type="date" data-mgr-date="${v.id}" value="${v.returnDate || getOffsetIsoDate(1)}" class="px-2.5 py-1.5 rounded-lg bg-[#191c25] border border-white/10 text-[11px] text-white" />
          <input type="time" data-mgr-time="${v.id}" value="${v.returnTime || '18:00'}" class="px-2.5 py-1.5 rounded-lg bg-[#191c25] border border-white/10 text-[11px] text-white" />
          <button type="button" data-mgr-toggle="${v.id}" class="px-3.5 py-1.5 rounded-full text-[11px] font-bold transition ${isAvail ? 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 border border-amber-400/40' : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/40'}">
            ${esc(isAvail ? dict.mgr_mark_booked : dict.mgr_mark_free)}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// Strict-Guardrail AI Concierge (Calls live /api/chat Gemini endpoint, with strict local fallback!)
const AI_CHIPS = {
  en: ['Live Availability', 'Prices & Packages', 'Payment Methods', 'How to Book?'],
  ru: ['Что свободно сейчас?', 'Цены и тарифы', 'Способы оплаты', 'Как забронировать?'],
  ar: ['المتاح الآن', 'الأسعار والباقات', 'طرق الدفع', 'كيف أحجز؟']
};

function getAiWelcome() {
  const market = MARKETS[state.marketId];
  if (state.lang === 'ru') return `Здравствуйте! Я ИИ-консьерж ${state.brand} (${market.city.ru}). Отвечаю строго по актуальному каталогу, ценам в ${market.currency} и наличию. Чем помочь?`;
  if (state.lang === 'ar') return `مرحباً بك! أنا المساعد الذكي الرسمي لـ ${state.brand} (${market.city.ar}). أقدم لك الأسعار الدقيقة بـ ${market.currency} والتوفر المباشر. كيف يمكنني خدمتك؟`;
  return `Welcome! I'm the official ${state.brand} AI Concierge in ${market.city.en}. Ask me about live availability, exact ${market.currency} rates, or instant booking.`;
}

function strictLocalAiReply(userText) {
  const t = userText.toLowerCase();
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const lang = state.lang;

  // Off-topic refusal guardrail
  const isOffTopic = /weather|politic|code|python|javascript|poem|joke|recipe|football|bitcoin|погод|политик|код|стих|анекдот|рецепт|طقس|سياس|برمج|شعر|نكت/.test(t);
  if (isOffTopic) {
    if (lang === 'ru') return `Я помогаю исключительно по каталогу, ценам и бронированию ${state.brand} в ${market.city.ru}. Подсказать свободные варианты на нужную дату?`;
    if (lang === 'ar') return `أعتذر، أختص فقط بالمساعدة في الحجوزات والأسعار والتوفر المباشر لدى ${state.brand} في ${market.city.ar}. هل تود معرفة الخيارات المتاحة اليوم؟`;
    return `I can only assist with ${state.brand}'s verified catalog, live availability, and bookings in ${market.city.en}. Would you like to check available options for your date?`;
  }

  const isAvail = /avail|free|now|status|свобод|наличи|сейчас|متاح|توفر|الآن/.test(t);
  const isPrice = /price|cost|rate|much|pack|цен|тариф|скольк|прайс|سعر|أسعار|باقة|كم/.test(t);
  const isPay = /pay|card|cash|mada|usdt|vat|tax|оплат|карт|нал|ндс|دفع|بطاق|مدى|ضريب/.test(t);
  const isBook = /book|reserv|how|airport|marina|брон|заказ|аэропорт|حجز|مطار|مرسى/.test(t);

  if (isAvail) {
    const emptyLbl = lang === 'ar' ? 'لا يوجد' : (lang === 'ru' ? 'Нет' : 'None');
    const freeList = activeItems.filter((i) => i.status === 'available').map((i) => i.name).join(', ') || emptyLbl;
    const bookedList = activeItems.filter((i) => i.status === 'booked').map((i) => `${i.name} (${formatShortDate(i.returnDate, lang)} ${i.returnTime})`).join(', ') || emptyLbl;
    if (lang === 'ru') return `Статус на сейчас: ✅ Свободно: ${freeList}. ⏳ Занято до: ${bookedList}. Нажмите «Открыть форму брони» или напишите в WhatsApp для фиксации!`;
    if (lang === 'ar') return `التوفر المباشر الآن: ✅ متاح فوراً: ${freeList}. ⏳ محجوز حتى: ${bookedList}. يمكنك تثبيت الحجز فوراً عبر النموذج أدناه أو واتساب!`;
    return `Live status right now: ✅ Available: ${freeList}. ⏳ Reserved until: ${bookedList}. Tap "Open Booking Form" below or message WhatsApp to lock your slot!`;
  }

  if (isPrice) {
    const list = activeItems.map((i) => `${i.name}: ${formatLocalPrice(i.baseUsd, market).text} ${niche.unitLabel[lang]}`).join(' · ');
    if (lang === 'ru') return `Актуальные тарифы (${market.vatLabel.ru}): ${list}. Какой вариант и на какую дату вас интересует?`;
    if (lang === 'ar') return `الأسعار المعتمدة (${market.vatLabel.ar}): ${list}. أي خيار وتاريخ يناسبك؟`;
    return `Verified rates (${market.vatLabel.en}): ${list}. Which option and date would you like to reserve?`;
  }

  if (isPay) {
    const badges = market.payBadges.join(', ');
    if (lang === 'ru') return `Принимаем: ${badges} (${market.vatLabel.ru}). Можно закрепить бронь онлайн депозитом 20% или подтвердить через WhatsApp.`;
    if (lang === 'ar') return `طرق الدفع المعتمدة: ${badges} (${market.vatLabel.ar}). يمكنك تثبيت الحجز بعربون 20% أونلاين أو عبر واتساب.`;
    return `We accept ${badges} (${market.vatLabel.en}). Lock your reservation instantly with a 20% deposit online or confirm via WhatsApp.`;
  }

  if (isBook) {
    if (lang === 'ru') return `Оформление занимает 30 секунд: выберите модель и дату в форме ниже (или нажмите WhatsApp), и наш консьерж в ${market.city.ru} сразу подтвердит подачу.`;
    if (lang === 'ar') return `الحجز يستغرق 30 ثانية فقط: افتح نموذج الحجز أدناه أو اضغط واتساب وسيقوم فريقنا في ${market.city.ar} بالتأكيد فوراً.`;
    return `Booking takes 30 seconds: tap "Open Booking Form" below or send via WhatsApp, and our ${market.city.en} concierge will confirm immediately.`;
  }

  // Check if user mentioned a specific model name
  const matched = activeItems.find((i) => t.includes(i.name.toLowerCase().split(' ')[0]) || t.includes(i.id.split('-')[0]));
  if (matched) {
    const p = formatLocalPrice(matched.baseUsd, market).text;
    const st = matched.status === 'available' ? I18N[lang].badge_avail : `${I18N[lang].badge_booked} ${formatShortDate(matched.returnDate, lang)} ${matched.returnTime}`;
    if (lang === 'ru') return `${matched.name} — от ${p} ${niche.unitLabel.ru}. Статус: ${st}. ${matched.specs.ru}. Забронировать на вашу дату?`;
    if (lang === 'ar') return `${matched.name} — ابتداءً من ${p} ${niche.unitLabel.ar}. الحالة: ${st}. ${matched.specs.ar}. هل ترغب في تثبيت الحجز؟`;
    return `${matched.name} starts from ${p} ${niche.unitLabel.en}. Status: ${st}. ${matched.specs.en}. Would you like to reserve it?`;
  }

  if (lang === 'ru') return `Я отвечаю строго по каталогу ${state.brand} в ${market.city.ru}. Спросите про цены, наличие или нажмите «Открыть форму брони» ниже!`;
  if (lang === 'ar') return `أساعدك حصراً بخصوص خدمات وأسعار ${state.brand} في ${market.city.ar}. اسأل عن التوفر والأسعار أو افتح نموذج الحجز أدناه!`;
  return `I assist strictly with ${state.brand}'s live catalog and bookings in ${market.city.en}. Ask about rates, live availability, or open the Booking Form below!`;
}

async function queryAiConcierge(message) {
  const market = MARKETS[state.marketId];
  const niche = NICHES[state.nicheId];
  const catalog = activeItems.map((i) => ({
    name: i.name,
    tag: i.tag[state.lang],
    price: formatLocalPrice(i.baseUsd, market).text,
    unit: niche.unitLabel[state.lang],
    status: i.status,
    returnInfo: i.status === 'booked' ? `${formatShortDate(i.returnDate, state.lang)} ${i.returnTime}` : '',
    specs: i.specs[state.lang]
  }));

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        lang: state.lang,
        brand: state.brand,
        niche: state.nicheId,
        market: {
          city: market.city[state.lang],
          country: market.country[state.lang],
          airport: market.airport,
          vatLabel: market.vatLabel[state.lang],
          payBadges: market.payBadges
        },
        catalog
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.reply && !data.fallback) return data.reply;
    }
  } catch (_) {}

  return strictLocalAiReply(message);
}

function renderAiChat() {
  const box = document.getElementById('ai-chat-messages');
  const chipsBox = document.getElementById('ai-quick-chips');
  const input = document.getElementById('ai-chat-input');
  if (!box || !chipsBox || !input) return;

  input.placeholder = I18N[state.lang].ai_placeholder;
  if (state.chatHistory.length === 0) {
    state.chatHistory.push({ role: 'ai', text: getAiWelcome() });
  }

  box.innerHTML = state.chatHistory.map((m) => {
    if (m.role === 'user') {
      return `<div class="flex justify-end"><div class="max-w-[82%] px-3.5 py-2 rounded-2xl rounded-br-sm accent-pill-active font-medium leading-relaxed">${esc(m.text)}</div></div>`;
    }
    return `<div class="flex justify-start"><div class="max-w-[88%] px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white/[0.06] border border-white/10 text-stone-200 leading-relaxed">${esc(m.text)}</div></div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;

  chipsBox.innerHTML = AI_CHIPS[state.lang]
    .map((label) => `<button type="button" class="ai-chip px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] text-stone-300 transition">${esc(label)}</button>`)
    .join('');

  const lastUser = [...state.chatHistory].reverse().find((m) => m.role === 'user');
  const waText = state.lang === 'ar'
    ? (lastUser ? `مرحباً ${state.brand}! من المساعد الذكي: "${lastUser.text}"` : `مرحباً ${state.brand}! أرغب في حجز خدمتكم الفاخرة.`)
    : (state.lang === 'ru'
      ? (lastUser ? `Здравствуйте, ${state.brand}! Из ИИ-чата: "${lastUser.text}"` : `Здравствуйте, ${state.brand}! Хочу оформить VIP-бронь.`)
      : (lastUser ? `Hello ${state.brand}! From AI Concierge: "${lastUser.text}"` : `Hello ${state.brand}! I would like to book your VIP service.`));
  document.getElementById('wa-popup-link').href = `https://wa.me/${state.whatsapp}?text=${encodeURIComponent(waText)}`;
}

async function sendUserChat(text) {
  const clean = text.trim().slice(0, 280);
  if (!clean) return;
  state.chatHistory.push({ role: 'user', text: clean });
  renderAiChat();

  const box = document.getElementById('ai-chat-messages');
  const typing = document.createElement('div');
  typing.className = 'flex justify-start';
  const typingLbl = state.lang === 'ar' ? 'المساعد الذكي يكتب...' : (state.lang === 'ru' ? 'ИИ-Консьерж печатает...' : 'AI Concierge...');
  typing.innerHTML = `<div class="px-3.5 py-2 rounded-2xl bg-white/[0.06] border border-white/10 accent-text text-[11px]">${esc(typingLbl)}</div>`;
  box.appendChild(typing);
  box.scrollTop = box.scrollHeight;

  const reply = await queryAiConcierge(clean);
  state.chatHistory.push({ role: 'ai', text: reply });
  renderAiChat();
}

// Secret Client Link & 2-Step Non-Spam WhatsApp Outreach Generator (?setup=1)
function updateSetupOutput() {
  const market = document.getElementById('gen-market').value;
  const niche = document.getElementById('gen-niche').value;
  const lang = document.getElementById('gen-lang').value;
  const brand = (document.getElementById('gen-brand').value.trim() || NICHES[niche].defaultBrand).toUpperCase();
  const wa = document.getElementById('gen-wa').value.replace(/\D/g, '') || MARKETS[market].defaultPhone;

  const origin = window.location.origin && window.location.origin !== 'null' && !window.location.origin.includes('127.0.0.1')
    ? window.location.origin
    : 'https://arabianconcierge.com';
  const url = `${origin}/${niche}?market=${encodeURIComponent(market)}&brand=${encodeURIComponent(brand)}&wa=${encodeURIComponent(wa)}&lang=${lang}`;
  document.getElementById('gen-url-out').value = url;

  const cityName = MARKETS[market].city[lang];
  let step1 = '', step2 = '';
  if (lang === 'ru') {
    step1 = `Здравствуйте! Посмотрел ваш профиль ${brand} (${cityName}) — собрал интерактивный VIP-прототип сайта с живым графиком, 3D-шоурумом и ИИ-консьержем прямо под ваш бренд. Можно скинуть ссылку посмотреть?`;
    step2 = `Вот ваша персональная демо-версия: ${url}\n\nТам уже встроен расчёт в ${MARKETS[market].currency}, статус занятости и авто-заявка в ваш WhatsApp. Если стиль нравится, соберу полноценный запуск под ваш домен за 5 дней!`;
  } else if (lang === 'ar') {
    step1 = `السلام عليكم! اطّلعت على خدمات ${brand} في ${cityName}، وجهزت لكم نموذجاً تفاعلياً فاخراً للحجز المباشر مع مساعد ذكي (AI) وعرض 3D باسم شركتكم. هل أرسل لكم الرابط للمعاينة؟`;
    step2 = `تفضلوا رابط العرض المخصص لشركتكم: ${url}\n\nيدعم الأسعار بـ ${MARKETS[market].currency} وحالة التوفر المباشر والربط الفوري بواتساب. إذا أعجبكم التصميم يمكننا إطلاقه رسمياً خلال 5 أيام.`;
  } else {
    step1 = `Hi! Saw ${brand} in ${cityName} and built a quick interactive VIP booking + AI concierge demo tailored to your brand (with live availability & ${MARKETS[market].currency} calculator). Mind if I drop the preview link here?`;
    step2 = `Here is your branded interactive preview: ${url}\n\nClients can check live availability, inspect in 3D, and send confirmed bookings straight to your WhatsApp. If you like this direction, I can launch the full site in 5–7 days!`;
  }

  document.getElementById('gen-msg1-out').value = step1;
  document.getElementById('gen-msg2-out').value = step2;
}

function renderAll() {
  applyTheme();
  applyLanguage();
  renderHub();
  renderNicheView();
  renderAiChat();
  if (window.lucide) window.lucide.createIcons();
  requestAnimationFrame(observeReveals);
}

// Event Bindings
function bindEvents() {
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.getAttribute('data-lang');
      state.chatHistory = [];
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('lang', state.lang);
        window.history.replaceState({}, '', u.toString());
      } catch (_) {}
      renderAll();
    });
  });

  document.getElementById('sound-toggle-btn').addEventListener('click', () => {
    const mode = (state.nicheId === 'yacht' && state.view === 'niche') ? 'ocean' : 'lounge';
    const on = soundscape.toggle(mode);
    updateSoundButtonUI();
    showToast(on ? I18N[state.lang].toast_sound_on : I18N[state.lang].toast_sound_off);
  });

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    document.getElementById('mobile-nav').classList.toggle('hidden');
  });
  document.querySelectorAll('#mobile-nav a').forEach((a) => {
    a.addEventListener('click', () => document.getElementById('mobile-nav').classList.add('hidden'));
  });

  // Hub card launch
  document.getElementById('hub-cards').addEventListener('click', (e) => {
    const card = e.target.closest('[data-launch-niche]');
    if (!card) return;
    state.nicheId = card.getAttribute('data-launch-niche');
    state.marketId = card.getAttribute('data-launch-market');
    state.brand = NICHES[state.nicheId].defaultBrand;
    state.whatsapp = MARKETS[state.marketId].defaultPhone;
    state.view = 'niche';
    state.customGlbUrl = '';
    if (soundscape.playing) soundscape.stop();
    loadNicheItems();
    try {
      window.history.pushState({ view: 'niche', nicheId: state.nicheId, marketId: state.marketId }, '', `/${state.nicheId}?market=${state.marketId}&lang=${state.lang}`);
    } catch (_) {}
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('popstate', () => {
    initFromUrl();
    renderAll();
  });

  document.getElementById('services-grid').addEventListener('click', (e) => {
    if (e.target.closest('.service-card')) openBookingModal();
  });

  document.getElementById('hub-open-gen-btn').addEventListener('click', () => {
    updateSetupOutput();
    toggleModal('setup-modal', true);
  });

  // Fleet category & availability filters
  document.getElementById('fleet-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('.fleet-filter-btn');
    if (!btn) return;
    state.filter = btn.getAttribute('data-filter');
    renderNicheView();
    if (window.lucide) window.lucide.createIcons();
    requestAnimationFrame(observeReveals);
  });

  document.getElementById('avail-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('.avail-filter-btn');
    if (!btn) return;
    state.availFilter = btn.getAttribute('data-avail');
    renderFleetGrid();
    if (window.lucide) window.lucide.createIcons();
    requestAnimationFrame(observeReveals);
  });

  // Card actions: details, 3D, book
  document.getElementById('fleet-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const act = btn.getAttribute('data-action');
    if (act === 'details') openDetailsModal(id);
    else if (act === '3d') {
      state.showroomItemId = id;
      state.showroom3dActive = true;
      renderShowroom();
      if (window.lucide) window.lucide.createIcons();
      document.getElementById('showroom').scrollIntoView({ behavior: 'smooth' });
    } else {
      openBookingModal(id);
    }
  });

  // 3D Showroom controls
  document.getElementById('showroom-models').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sr-id]');
    if (!btn) return;
    state.showroomItemId = btn.getAttribute('data-sr-id');
    state.customGlbUrl = '';
    renderShowroom();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('showroom-swatches').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-finish]');
    if (!btn) return;
    state.showroomFinish = btn.getAttribute('data-finish');
    renderShowroom();
    if (window.lucide) window.lucide.createIcons();
  });

  document.getElementById('glb-file-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (state.customGlbUrl) URL.revokeObjectURL(state.customGlbUrl);
    state.customGlbUrl = URL.createObjectURL(file);
    renderShowroom();
    showToast(`3D Model loaded: ${file.name}`);
  });

  // FAQ
  document.getElementById('faq-list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-faq]');
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-faq'), 10);
    state.openFaq = state.openFaq === idx ? -1 : idx;
    renderFaqs();
    if (window.lucide) window.lucide.createIcons();
    requestAnimationFrame(observeReveals);
  });

  // Booking triggers
  ['nav-book-btn', 'hero-book-btn', 'cta-book-btn', 'sr-book-btn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => openBookingModal(id === 'sr-book-btn' ? state.showroomItemId : null));
  });

  document.getElementById('det-book-btn').addEventListener('click', () => {
    toggleModal('details-modal', false);
    openBookingModal(state.selectedItemId);
  });

  document.getElementById('f-item').addEventListener('change', updatePriceCalculator);
  document.getElementById('f-duration').addEventListener('change', updatePriceCalculator);

  document.getElementById('reservation-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const payMode = document.getElementById('f-payment').value;
    const calc = updatePriceCalculator();
    const date = document.getElementById('f-date').value;
    const time = document.getElementById('f-time').value;
    const refId = state.marketId.slice(0, 3).toUpperCase() + '-' + Math.floor(100000 + Math.random() * 900000);

    if (payMode === 'deposit' || payMode === 'full') {
      const isFull = payMode === 'full';
      const chargeLocal = isFull ? calc.totalLocal : calc.depLocal;
      const chargeUsd = isFull ? calc.totalUsd : calc.depUsd;
      state.pendingCheckout = { refId, item: calc.item, date, time, chargeLocal, chargeUsd, currency: calc.market.currency };
      document.getElementById('chk-merchant-name').textContent = `${state.brand} (${calc.market.country[state.lang]})`;
      document.getElementById('chk-item-name').textContent = calc.item.name;
      document.getElementById('chk-schedule-val').textContent = `${date} · ${time}`;
      document.getElementById('chk-amount-val').innerHTML = `<bdi dir="ltr">${esc(chargeLocal.toLocaleString())} ${esc(calc.market.currency)} ($${esc(chargeUsd.toLocaleString())})</bdi>`;
      toggleModal('checkout-modal', true);
    } else {
      document.getElementById('form-sent-details').textContent = `Ref #${refId} · ${calc.item.name} · ${date} (${time}).`;
      document.getElementById('form-success-box').classList.remove('hidden');
    }
  });

  document.getElementById('form-wa-send-btn').addEventListener('click', () => {
    const msg = buildReservationSummary();
    window.open(`https://wa.me/${state.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  });

  document.getElementById('simulate-pay-btn').addEventListener('click', () => {
    if (!state.pendingCheckout) return;
    const { refId, item, date, time, chargeLocal, currency } = state.pendingCheckout;
    item.status = 'booked';
    item.unitsLeft = 0;
    item.returnDate = date || getOffsetIsoDate(1);
    item.returnTime = '23:00';
    item.nextFreeTime = '23:30';
    item.note = {
      en: `Locked via Online Deposit (Ref #${refId})`,
      ru: `Оплачено онлайн (Ref #${refId})`,
      ar: `تم التثبيت بالدفع الفوري (Ref #${refId})`
    };
    renderFleetGrid();
    updatePriceCalculator();
    if (window.lucide) window.lucide.createIcons();
    requestAnimationFrame(observeReveals);

    toggleModal('checkout-modal', false);
    const detailsEl = document.getElementById('form-sent-details');
    detailsEl.innerHTML = `✅ <strong>${esc(chargeLocal.toLocaleString())} ${esc(currency)}</strong> · Ref #${esc(refId)} · ${esc(item.name)} (${esc(date)} ${esc(time)}). <button type="button" id="send-paid-wa" class="underline accent-text font-bold ms-1">${esc(I18N[state.lang].send_receipt_wa)}</button>`;
    document.getElementById('form-success-box').classList.remove('hidden');
    document.getElementById('send-paid-wa').addEventListener('click', () => {
      window.open(`https://wa.me/${state.whatsapp}?text=${encodeURIComponent(buildReservationSummary(refId))}`, '_blank', 'noopener,noreferrer');
    });
    showToast(I18N[state.lang].toast_paid);
  });

  // Manager Board
  document.getElementById('open-manager-btn').addEventListener('click', () => {
    renderManagerBoard();
    toggleModal('manager-modal', true);
  });
  document.getElementById('manager-fleet-list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mgr-toggle]');
    if (!btn) return;
    const id = btn.getAttribute('data-mgr-toggle');
    const v = activeItems.find((i) => i.id === id);
    if (!v) return;
    const dInp = document.querySelector(`input[data-mgr-date="${id}"]`);
    const tInp = document.querySelector(`input[data-mgr-time="${id}"]`);
    if (v.status === 'available') {
      v.status = 'booked';
      v.unitsLeft = 0;
      v.returnDate = (dInp && dInp.value) || getOffsetIsoDate(1);
      v.returnTime = (tInp && tInp.value) || '18:00';
      const [hh, mm] = v.returnTime.split(':').map(Number);
      const nm = (hh * 60 + mm + 30) % (24 * 60);
      v.nextFreeTime = `${String(Math.floor(nm / 60)).padStart(2, '0')}:${String(nm % 60).padStart(2, '0')}`;
      v.note = { en: 'Reserved via Owner Panel', ru: 'Забронировано владельцем', ar: 'محجوز عبر لوحة المدير' };
    } else {
      v.status = 'available';
      v.unitsLeft = 1;
      v.returnDate = '';
      v.returnTime = '';
      v.nextFreeTime = '';
      v.note = { en: 'Available Now · Instant Lock', ru: 'Свободно сейчас · быстрая бронь', ar: 'متاح الآن · حجز فوري' };
    }
    renderManagerBoard();
    renderFleetGrid();
    if (window.lucide) window.lucide.createIcons();
    requestAnimationFrame(observeReveals);
  });

  // AI Chat Widget
  ['wa-float-btn', 'cta-wa-btn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => document.getElementById('wa-popup').classList.toggle('hidden'));
  });
  document.getElementById('close-wa-popup').addEventListener('click', () => {
    document.getElementById('wa-popup').classList.add('hidden');
  });
  document.getElementById('ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('ai-chat-input');
    const val = inp.value;
    inp.value = '';
    sendUserChat(val);
  });
  document.getElementById('ai-quick-chips').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.target.closest('.ai-chip');
    if (!btn) return;
    const text = btn.textContent.trim();
    document.getElementById('wa-popup').classList.remove('hidden');
    sendUserChat(text);
  });
  document.getElementById('ai-open-booking').addEventListener('click', () => {
    document.getElementById('wa-popup').classList.add('hidden');
    openBookingModal();
  });

  // Setup Generator events (?setup=1)
  ['gen-market', 'gen-niche', 'gen-lang', 'gen-brand', 'gen-wa'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateSetupOutput);
    if (el) el.addEventListener('change', updateSetupOutput);
  });
  document.getElementById('copy-gen-url').addEventListener('click', () => copyText(document.getElementById('gen-url-out').value));
  document.getElementById('copy-gen-msg1').addEventListener('click', () => copyText(document.getElementById('gen-msg1-out').value));
  document.getElementById('copy-gen-msg2').addEventListener('click', () => copyText(document.getElementById('gen-msg2-out').value));
  document.getElementById('open-gen-preview').addEventListener('click', () => {
    window.open(document.getElementById('gen-url-out').value, '_blank');
  });

  // Close buttons & backdrop clicks for all modals
  [
    ['details-modal', 'close-details-modal'],
    ['booking-modal', 'close-booking-modal'],
    ['checkout-modal', 'close-checkout-modal'],
    ['manager-modal', 'close-manager-modal'],
    ['setup-modal', 'close-setup-modal']
  ].forEach(([modalId, closeId]) => {
    const m = document.getElementById(modalId);
    const c = document.getElementById(closeId);
    if (c) c.addEventListener('click', () => toggleModal(modalId, false));
    if (m) m.addEventListener('click', (e) => { if (e.target.id === modalId) toggleModal(modalId, false); });
  });
}

// Boot
initFromUrl();
bindEvents();
renderAll();
if (state.isSetupMode) {
  updateSetupOutput();
  toggleModal('setup-modal', true);
}
