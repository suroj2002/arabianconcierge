// 5 GCC Markets & 4 Luxury Niches Data Engine (V3)

export const MARKETS = {
  dubai: {
    id: 'dubai',
    country: { en: 'UAE', ru: 'ОАЭ', ar: 'الإمارات' },
    city: { en: 'Dubai', ru: 'Дубай', ar: 'دبي' },
    sub: { en: 'DUBAI · UAE', ru: 'ДУБАЙ · ОАЭ', ar: 'دبي · الإمارات' },
    currency: 'AED',
    currencySymbol: 'AED',
    usdRate: 3.67,
    vat: 0.05,
    vatLabel: { en: '5% UAE VAT', ru: '5% НДС ОАЭ', ar: '5% ضريبة القيمة المضافة' },
    airport: 'DXB / DWC',
    defaultLang: 'en',
    defaultPhone: '971500000000',
    marina: { en: 'Dubai Marina & Palm Jumeirah', ru: 'Dubai Marina и Palm Jumeirah', ar: 'دبي مارينا ونخلة جميرا' },
    areas: {
      en: ['Dubai Marina', 'Downtown / Burj Khalifa', 'Palm Jumeirah', 'DXB Airport', 'DIFC', 'Abu Dhabi'],
      ru: ['Dubai Marina', 'Downtown / Burj Khalifa', 'Palm Jumeirah', 'Аэропорт DXB', 'DIFC', 'Абу-Даби'],
      ar: ['دبي مارينا', 'وسط مدينة دبي', 'نخلة جميرا', 'مطار دبي DXB', 'مركز دبي المالي DIFC', 'أبوظبي']
    },
    payments: {
      en: [
        { value: 'deposit', label: '20% Instant Lock (Apple Pay / Stripe / Ziina)' },
        { value: 'full', label: '100% Online Card / Apple Pay' },
        { value: 'whatsapp', label: 'Hold & Confirm via WhatsApp' },
        { value: 'usdt', label: 'USDT (TRC20) / Cash (AED/USD)' }
      ],
      ru: [
        { value: 'deposit', label: 'Депозит 20% онлайн (Apple Pay / Stripe / Ziina)' },
        { value: 'full', label: '100% оплата картой / Apple Pay' },
        { value: 'whatsapp', label: 'Подтвердить через WhatsApp' },
        { value: 'usdt', label: 'USDT (TRC20) / Наличные (AED/USD)' }
      ],
      ar: [
        { value: 'deposit', label: 'عربون فوري 20% (Apple Pay / بطاقة)' },
        { value: 'full', label: 'دفع 100% أونلاين (بطاقة / Apple Pay)' },
        { value: 'whatsapp', label: 'تأكيد الحجز عبر واتساب' },
        { value: 'usdt', label: 'USDT أو الدفع نقداً (درهم/دولار)' }
      ]
    },
    payBadges: ['Apple Pay', 'Visa / Mastercard', 'Ziina', 'USDT']
  },

  riyadh: {
    id: 'riyadh',
    country: { en: 'Saudi Arabia', ru: 'Саудовская Аравия', ar: 'السعودية' },
    city: { en: 'Riyadh', ru: 'Эр-Рияд', ar: 'الرياض' },
    sub: { en: 'RIYADH · SAUDI ARABIA', ru: 'ЭР-РИЯД · САУДОВСКАЯ АРАВИЯ', ar: 'الرياض · السعودية' },
    currency: 'SAR',
    currencySymbol: 'SAR',
    usdRate: 3.75,
    vat: 0.15,
    vatLabel: { en: '15% KSA VAT', ru: '15% НДС КСА', ar: '15% ضريبة القيمة المضافة' },
    airport: 'RUH (King Khalid)',
    defaultLang: 'ar',
    defaultPhone: '966500000000',
    marina: { en: 'Diriyah & KAFD Riyadh', ru: 'Дирия и KAFD Эр-Рияд', ar: 'الدرعية ومركز الملك عبدالله المالي' },
    areas: {
      en: ['KAFD Financial District', 'Olaya & Kingdom Tower', 'RUH Airport', 'Diplomatic Quarter', 'Diriyah'],
      ru: ['KAFD (Деловой центр)', 'Olaya и Kingdom Tower', 'Аэропорт RUH', 'Дипквартал', 'Дирия'],
      ar: ['كافد (KAFD)', 'العليا وبرج المملكة', 'مطار الملك خالد RUH', 'الحي الدبلوماسي', 'الدرعية']
    },
    payments: {
      en: [
        { value: 'deposit', label: '20% Instant Lock (Mada / Apple Pay)' },
        { value: 'full', label: '100% Online (Mada / Visa / Moyasar)' },
        { value: 'whatsapp', label: 'Hold & Confirm via WhatsApp' },
        { value: 'cash', label: 'STC Pay / Corporate Invoice / Cash (SAR)' }
      ],
      ru: [
        { value: 'deposit', label: 'Депозит 20% (Mada / Apple Pay)' },
        { value: 'full', label: '100% онлайн (Mada / Visa)' },
        { value: 'whatsapp', label: 'Подтвердить через WhatsApp' },
        { value: 'cash', label: 'STC Pay / Счёт / Наличные (SAR)' }
      ],
      ar: [
        { value: 'deposit', label: 'عربون تثبيت 20% (مدى / Apple Pay)' },
        { value: 'full', label: 'دفع 100% أونلاين (مدى / فيزا)' },
        { value: 'whatsapp', label: 'تثبيت الحجز عبر واتساب' },
        { value: 'cash', label: 'STC Pay / فاتورة شركات / كاش' }
      ]
    },
    payBadges: ['Mada مدى', 'Apple Pay', 'STC Pay', 'Visa / MC']
  },

  jeddah: {
    id: 'jeddah',
    country: { en: 'Saudi Arabia', ru: 'Саудовская Аравия', ar: 'السعودية' },
    city: { en: 'Jeddah & Makkah', ru: 'Джидда и Мекка', ar: 'جدة ومكة' },
    sub: { en: 'JEDDAH · MAKKAH · MADINAH', ru: 'ДЖИДДА · МЕККА · МЕДИНА', ar: 'جدة · مكة · المدينة' },
    currency: 'SAR',
    currencySymbol: 'SAR',
    usdRate: 3.75,
    vat: 0.15,
    vatLabel: { en: '15% KSA VAT', ru: '15% НДС КСА', ar: '15% ضريبة القيمة المضافة' },
    airport: 'JED (King Abdulaziz)',
    defaultLang: 'ar',
    defaultPhone: '966500000000',
    marina: { en: 'Jeddah Yacht Club & Red Sea', ru: 'Jeddah Yacht Club и Красное море', ar: 'نادي جدة لليخوت والبحر الأحمر' },
    areas: {
      en: ['JED Airport Terminal 1', 'Makkah Clock Tower / Haram', 'Madinah Al-Munawwarah', 'Jeddah Yacht Club', 'Obhur Red Sea'],
      ru: ['Аэропорт Джидды JED', 'Мекка (Аль-Харам)', 'Медина', 'Jeddah Yacht Club', 'Обухр (Красное море)'],
      ar: ['مطار الملك عبدالعزيز JED', 'مكة المكرمة (الحرم)', 'المدينة المنورة', 'نادي جدة لليخوت', 'أبحر والبحر الأحمر']
    },
    payments: {
      en: [
        { value: 'deposit', label: '20% Instant Lock (Mada / Apple Pay)' },
        { value: 'full', label: '100% Online (Mada / Visa / Mastercard)' },
        { value: 'whatsapp', label: 'Confirm Umrah / VIP Trip via WhatsApp' },
        { value: 'cash', label: 'STC Pay / Cash to Chauffeur (SAR/USD)' }
      ],
      ru: [
        { value: 'deposit', label: 'Депозит 20% (Mada / Apple Pay)' },
        { value: 'full', label: '100% онлайн картой' },
        { value: 'whatsapp', label: 'Подтвердить VIP-трансфер в WhatsApp' },
        { value: 'cash', label: 'STC Pay / Наличные водителю (SAR/USD)' }
      ],
      ar: [
        { value: 'deposit', label: 'عربون فوري 20% (مدى / Apple Pay)' },
        { value: 'full', label: 'دفع 100% أونلاين (مدى / فيزا)' },
        { value: 'whatsapp', label: 'تأكيد توصيل العمرة / VIP عبر واتساب' },
        { value: 'cash', label: 'STC Pay أو نقداً للسائق' }
      ]
    },
    payBadges: ['Mada مدى', 'Apple Pay', 'STC Pay', 'Visa / MC']
  },

  doha: {
    id: 'doha',
    country: { en: 'Qatar', ru: 'Катар', ar: 'قطر' },
    city: { en: 'Doha', ru: 'Доха', ar: 'الدوحة' },
    sub: { en: 'DOHA · QATAR', ru: 'ДОХА · КАТАР', ar: 'الدوحة · قطر' },
    currency: 'QAR',
    currencySymbol: 'QAR',
    usdRate: 3.64,
    vat: 0,
    vatLabel: { en: '0% VAT (Tax-Free Qatar)', ru: '0% НДС (Катар)', ar: '0% ضريبة (معفى في قطر)' },
    airport: 'DOH (Hamad Intl)',
    defaultLang: 'en',
    defaultPhone: '97450000000',
    marina: { en: 'The Pearl-Qatar & Lusail Marina', ru: 'The Pearl и Lusail Marina', ar: 'اللؤلؤة ومارينا لوسيل' },
    areas: {
      en: ['Hamad Intl Airport (DOH)', 'The Pearl-Qatar', 'Lusail Marina', 'West Bay', 'Katara & Msheireb'],
      ru: ['Аэропорт Хамад (DOH)', 'The Pearl-Qatar', 'Lusail Marina', 'West Bay', 'Катара и Мшейреб'],
      ar: ['مطار حمد الدولي DOH', 'اللؤلؤة قطر', 'مارينا لوسيل', 'الخليج الغربي', 'كتارا ومشيرب']
    },
    payments: {
      en: [
        { value: 'deposit', label: '20% Instant Lock (Apple Pay / Card)' },
        { value: 'full', label: '100% Online (Visa / Mastercard)' },
        { value: 'whatsapp', label: 'Hold & Confirm via WhatsApp' },
        { value: 'cash', label: 'Corporate Invoice / Cash (QAR/USD)' }
      ],
      ru: [
        { value: 'deposit', label: 'Депозит 20% онлайн (Apple Pay / Карта)' },
        { value: 'full', label: '100% оплата картой' },
        { value: 'whatsapp', label: 'Подтвердить через WhatsApp' },
        { value: 'cash', label: 'Корпоративный счёт / Наличные (QAR)' }
      ],
      ar: [
        { value: 'deposit', label: 'عربون تثبيت 20% (Apple Pay / بطاقة)' },
        { value: 'full', label: 'دفع 100% أونلاين (فيزا / ماستركارد)' },
        { value: 'whatsapp', label: 'تأكيد الحجز عبر واتساب' },
        { value: 'cash', label: 'فاتورة شركات / نقداً (ريال قطري)' }
      ]
    },
    payBadges: ['Apple Pay', 'Visa / Mastercard', 'QPay', '0% VAT']
  },

  muscat: {
    id: 'muscat',
    country: { en: 'Oman', ru: 'Оман', ar: 'عُمان' },
    city: { en: 'Muscat', ru: 'Маскат', ar: 'مسقط' },
    sub: { en: 'MUSCAT · OMAN', ru: 'МАСКАТ · ОМАН', ar: 'مسقط · عُمان' },
    currency: 'OMR',
    currencySymbol: 'OMR',
    usdRate: 0.385,
    vat: 0.05,
    vatLabel: { en: '5% Oman VAT', ru: '5% НДС Омана', ar: '5% ضريبة القيمة المضافة' },
    airport: 'MCT (Muscat Intl)',
    defaultLang: 'en',
    defaultPhone: '96890000000',
    marina: { en: 'Al Mouj Marina & Daymaniyat', ru: 'Al Mouj Marina и Дайманият', ar: 'مرسى الموج وجزر الديمانيات' },
    areas: {
      en: ['Muscat Intl Airport (MCT)', 'Al Mouj Marina', 'Shatti Al Qurum', 'Jebel Akhdar', 'Nizwa & Wahiba Sands'],
      ru: ['Аэропорт Маската (MCT)', 'Al Mouj Marina', 'Шатти Аль-Курум', 'Джебель Ахдар', 'Низва и Вахиба'],
      ar: ['مطار مسقط الدولي MCT', 'مرسى الموج', 'شاطئ القرم', 'الجبل الأخضر', 'نزوى ورمال وهيبة']
    },
    payments: {
      en: [
        { value: 'deposit', label: '20% Instant Lock (Apple Pay / Card)' },
        { value: 'full', label: '100% Online (Visa / Mastercard)' },
        { value: 'whatsapp', label: 'Hold & Confirm via WhatsApp' },
        { value: 'cash', label: 'Bank Transfer / Cash (OMR/USD)' }
      ],
      ru: [
        { value: 'deposit', label: 'Депозит 20% (Apple Pay / Карта)' },
        { value: 'full', label: '100% оплата картой' },
        { value: 'whatsapp', label: 'Подтвердить через WhatsApp' },
        { value: 'cash', label: 'Банковский перевод / Наличные (OMR)' }
      ],
      ar: [
        { value: 'deposit', label: 'عربون فوري 20% (Apple Pay / بطاقة)' },
        { value: 'full', label: 'دفع 100% أونلاين (فيزا / ماستركارد)' },
        { value: 'whatsapp', label: 'تأكيد الحجز عبر واتساب' },
        { value: 'cash', label: 'تحويل بنكي / نقداً (ريال عماني)' }
      ]
    },
    payBadges: ['Apple Pay', 'Visa / Mastercard', 'Thawani', 'OMR']
  }
};

// Helper to convert USD base price to local market currency cleanly
export function formatLocalPrice(usdAmount, market) {
  const raw = usdAmount * market.usdRate;
  if (market.currency === 'OMR') {
    const val = Math.max(5, Math.round(raw));
    return { amount: val, text: `${val.toLocaleString()} OMR` };
  }
  const val = Math.round(raw / 10) * 10;
  return { amount: val, text: `${val.toLocaleString()} ${market.currency}` };
}

export const NICHES = {
  chauffeur: {
    id: 'chauffeur',
    themeClass: 'theme-gold',
    soundMode: 'lounge',
    defaultBrand: 'ROYAL CHAUFFEUR',
    heroImage: '/images/hero-maybach.jpg',
    storyImage: '/images/story-bmw.jpg',
    unitLabel: { en: '/ 5 hrs', ru: '/ 5 часов', ar: '/ 5 ساعات' },
    badge: { en: 'Private Chauffeur · 24/7 Dispatch', ru: 'Личный водитель VIP · 24/7', ar: 'سائق خاص VIP · على مدار الساعة' },
    heroTitle: {
      en: 'Elegance, discretion, & precision in every mile',
      ru: 'Роскошь, статус и точность в каждой поездке',
      ar: 'الفخامة والخصوصية والدقة في كل رحلة'
    },
    heroSub: {
      en: 'Premier executive chauffeur service with uniformed protocol drivers, live flight tracking, and 2025–2026 flagship sedans, SUVs, and VIP vans.',
      ru: 'Премиальный сервис личного водителя: встреча в аэропорту с табличкой, деловые поездки, VIP-трансферы на флагманах 2025–2026 года.',
      ar: 'أرقى خدمة سائق خاص لرجال الأعمال وكبار الشخصيات: استقبال المطار، اجتماعات الأعمال، والرحلات الفاخرة بأحدث موديلات 2025–2026.'
    },
    durations: {
      en: [
        { value: 'airport', label: 'Airport VIP Transfer (One Way)', mult: 0.45 },
        { value: '5h', label: '5 Hours Executive Hire', mult: 1.0 },
        { value: '10h', label: '10 Hours Full Day Chauffeur', mult: 1.75 },
        { value: 'intercity', label: 'Inter-City / Umrah VIP Roundtrip', mult: 1.45 }
      ],
      ru: [
        { value: 'airport', label: 'VIP-трансфер из/в аэропорт', mult: 0.45 },
        { value: '5h', label: '5 часов с водителем', mult: 1.0 },
        { value: '10h', label: '10 часов (Полный день)', mult: 1.75 },
        { value: 'intercity', label: 'Междугородний VIP-трансфер', mult: 1.45 }
      ],
      ar: [
        { value: 'airport', label: 'توصيل المطار VIP (اتجاه واحد)', mult: 0.45 },
        { value: '5h', label: 'حجز 5 ساعات مع سائق', mult: 1.0 },
        { value: '10h', label: '10 ساعات (يوم كامل مع سائق)', mult: 1.75 },
        { value: 'intercity', label: 'رحلة بين المدن / توصيل العمرة VIP', mult: 1.45 }
      ]
    },
    extraField: {
      en: { label: 'Flight Number / Welcome Sign Name (Optional)', placeholder: 'e.g. EK 204 · Mr. Al-Mansoor' },
      ru: { label: 'Номер рейса / Имя на табличке (по желанию)', placeholder: 'Напр.: EK 204 · Alexey' },
      ar: { label: 'رقم الرحلة / الاسم على لوحة الاستقبال (اختياري)', placeholder: 'مثال: SV 102 · الشيخ منصور' }
    },
    categories: [
      { id: 'all', en: 'All Fleet', ru: 'Весь парк', ar: 'الكل' },
      { id: 'sedan', en: 'Flagship Sedans', ru: 'Люкс-седаны', ar: 'سيدان فاخرة' },
      { id: 'suv', en: 'VIP SUVs', ru: 'VIP Внедорожники', ar: 'دفع رباعي VIP' },
      { id: 'van', en: 'Executive Vans', ru: 'VIP Минивэны', ar: 'فان عائلي VIP' }
    ],
    services: [
      { icon: 'plane-landing', en: ['Airport Meet & Greet', '90 min free flight-delay waiting & private terminal escort.'], ru: ['Встреча в аэропорту', '90 минут бесплатного ожидания и встреча с табличкой.'], ar: ['استقبال المطار', '90 دقيقة انتظار مجاني مع تتبع حي للرحلات.'] },
      { icon: 'briefcase', en: ['Executive Roadshows', 'Dedicated hourly chauffeur for board meetings & delegations.'], ru: ['Деловые поездки', 'Почасовой водитель для встреч, форумов и делегаций.'], ar: ['اجتماعات الأعمال', 'سائق خاص بالساعة لكبار التنفيذيين والوفود.'] },
      { icon: 'compass', en: ['City & Cultural Tours', 'Private tailored itineraries at your own pace with VIP comfort.'], ru: ['Приватные туры', 'Индивидуальные маршруты по главным локациям города.'], ar: ['جولات خاصة', 'جولات سياحية فاخرة مصممة حسب جدولك الخاص.'] },
      { icon: 'map-pin', en: ['Inter-City & VIP Transfers', 'Seamless long-distance comfort between major cities & sanctuaries.'], ru: ['Межгород VIP', 'Комфортные поездки между городами от двери до двери.'], ar: ['تنقل بين المدن', 'رحلات فاخرة ومريحة بين المدن والمقدسات.'] }
    ],
    items: [
      {
        id: 'maybach-s680',
        category: 'sedan',
        name: 'Mercedes-Maybach S-Class',
        tag: { en: 'Flagship Sedan', ru: 'Флагманский седан', ar: 'سيدان ملكية' },
        specs: { en: '4 Seats · 2025 Model · First-Class Rear Lounge', ru: '4 места · 2025 · Салон первого класса', ar: '4 مقاعد · موديل 2025 · مقصورة ملكية' },
        baseUsd: 330,
        status: 'available',
        unitsLeft: 2,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Ready now · 25 min VIP dispatch', ru: 'Свободна · подача за 25 мин', ar: 'جاهزة الآن · وصول خلال 25 دقيقة' },
        image: '/images/hero-maybach.jpg',
        model3d: '/models/maybach.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Chilled Evian Water', 'High-Speed 5G Wi-Fi', 'Massage Executive Seats', 'Privacy Blinds', 'Uniformed Protocol Driver', 'Flight Tracking'],
          ru: ['Охлаждённая вода Evian', 'Высокоскоростной 5G Wi-Fi', 'Кресла с массажем', 'Шторки приватности', 'Водитель в костюме', 'Контроль рейсов'],
          ar: ['مياه مبردة فاخرة', 'واي فاي 5G سريع', 'مقاعد مساج تنفيذية', 'ستائر خصوصية', 'سائق بروتوكول بالزي الرسمي', 'تتبع الرحلات']
        }
      },
      {
        id: 'bmw-7-series',
        category: 'sedan',
        name: 'BMW 7 Series i7 Executive',
        tag: { en: 'Executive Sedan', ru: 'Представительский седан', ar: 'سيدان تنفيذية' },
        specs: { en: '4 Seats · 2025 · 31" Rear Theatre Screen', ru: '4 места · 2025 · Экран 31" для пассажиров', ar: '4 مقاعد · 2025 · شاشة سينما خلفية 31 بوصة' },
        baseUsd: 310,
        status: 'booked',
        unitsLeft: 0,
        returnOffsetDays: 1,
        returnTime: '18:00',
        nextFreeTime: '18:30',
        note: { en: 'Corporate Diplomatic Roadshow', ru: 'Корпоративная бронь делегации', ar: 'حجز وفد دبلوماسي خاص' },
        image: '/images/story-bmw.jpg',
        model3d: '/models/bmw7.glb',
        sketchfabId: 'a0b6c5f5d1a949d6a0a56a92f9c5b222',
        amenities: {
          en: ['31" Cinema Screen', 'Executive Lounge Seating', '5G Wi-Fi & USB-C', 'Chilled Refreshments', 'Acoustic Glass', 'Uniformed Chauffeur'],
          ru: ['Киноэкран 31"', 'Кресла Executive Lounge', '5G Wi-Fi и USB-C', 'Прохладительные напитки', 'Акустические стёкла', 'Водитель в костюме'],
          ar: ['شاشة سينما 31 بوصة', 'مقاعد صالة تنفيذية', 'واي فاي 5G وشحن سريع', 'مشروبات مبردة', 'زجاج عازل للصوت', 'سائق محترف']
        }
      },
      {
        id: 'rr-cullinan',
        category: 'suv',
        name: 'Rolls-Royce Cullinan',
        tag: { en: 'Ultra-Luxury SUV', ru: 'Ультра-люкс SUV', ar: 'دفع رباعي فائق الفخامة' },
        specs: { en: '4 Seats · V12 · Starlight Headliner', ru: '4 места · V12 · Потолок Звёздное небо', ar: '4 مقاعد · V12 · سقف النجوم المضيء' },
        baseUsd: 870,
        status: 'available',
        unitsLeft: 1,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Last flagship unit today · Instant lock', ru: 'Последнее авто сегодня · мгновенная бронь', ar: 'آخر سيارة متاحة اليوم · تثبيت فوري' },
        image: '/images/car-cullinan.jpg',
        model3d: '/models/cullinan.glb',
        sketchfabId: '8a0f3e60f9f848c096f6e7849c36b4f0',
        amenities: {
          en: ['Starlight Roof', 'VIP Protocol Chauffeur', 'Champagne Cooler', 'Red-Carpet Arrival', 'Privacy Glass', '5G Wi-Fi'],
          ru: ['Звёздное небо', 'VIP-водитель по протоколу', 'Охладитель напитков', 'Подача на VIP-события', 'Тонировка приватности', '5G Wi-Fi'],
          ar: ['سقف النجوم المضيء', 'سائق بروتوكول VIP', 'مبرد مشروبات', 'وصول فاخر للمناسبات', 'زجاج خصوصية', 'واي فاي 5G']
        }
      },
      {
        id: 'mercedes-v-class',
        category: 'van',
        name: 'Mercedes-Benz V-Class VIP',
        tag: { en: 'Family & Group VIP', ru: 'VIP Минивэн', ar: 'فان عائلي VIP' },
        specs: { en: '7 Seats · Captain Leather Chairs · Extra Luggage', ru: '7 мест · Капитанские кресла · Большой багажник', ar: '7 مقاعد · مقاعد كابتن جلدية · مساحة أمتعة واسعة' },
        baseUsd: 260,
        status: 'booked',
        unitsLeft: 0,
        returnOffsetDays: 1,
        returnTime: '14:00',
        nextFreeTime: '14:30',
        note: { en: 'VIP Family Airport & Intercity Transfer', ru: 'VIP-трансфер семьи из аэропорта', ar: 'رحلة عائلية VIP من المطار' },
        image: '/images/car-vclass.jpg',
        model3d: '/models/vclass.glb',
        sketchfabId: '3e2f5b4a1c8e4b6d8a2c3d4e5f6a7b8c',
        amenities: {
          en: ['7 Captain Chairs', 'Conference Table', '8 Large Suitcases', '5G Wi-Fi & Power', 'Child Seat Available', 'Airport Meet & Greet'],
          ru: ['7 капитанских кресел', 'Бизнес-столик', 'До 8 больших чемоданов', '5G Wi-Fi и розетки', 'Детское кресло', 'Встреча в аэропорту'],
          ar: ['7 مقاعد كابتن فاخرة', 'طاولة اجتماعات', 'يتسع لـ 8 حقائب كبيرة', 'واي فاي 5G', 'مقعد أطفال متوفر', 'استقبال المطار']
        }
      }
    ]
  },

  rental: {
    id: 'rental',
    themeClass: 'theme-carbon',
    soundMode: 'lounge',
    defaultBrand: 'APEX EXOTICS',
    heroImage: '/images/rental-hero.jpg',
    storyImage: '/images/car-cullinan.jpg',
    unitLabel: { en: '/ day', ru: '/ сутки', ar: '/ يوم' },
    badge: { en: 'Self-Drive Exotics · 30-Min Door Delivery', ru: 'Аренда суперкаров · Доставка за 30 мин', ar: 'تأجير سيارات فاخرة · توصيل خلال 30 دقيقة' },
    heroTitle: {
      en: 'Command the streets in iconic supercars',
      ru: 'Управляйте легендами без компромиссов',
      ar: 'قُد أفخم السيارات الرياضية والفارهة'
    },
    heroSub: {
      en: 'Zero-hassle luxury car rental delivered directly to your hotel, residence, or airport terminal. Full comprehensive insurance and 24/7 road concierge.',
      ru: 'Аренда суперкаров и люкс-SUV с подачей прямо к отелю или в аэропорт за 30 минут. Полная страховка, прозрачные условия, без скрытых комиссий.',
      ar: 'تأجير سيارات رياضية وفارهة مع توصيل فوري إلى الفندق أو المطار خلال 30 دقيقة. تأمين شامل وخدمة دعم على مدار الساعة.'
    },
    durations: {
      en: [
        { value: '1d', label: '1 Day Rental (250 km included)', mult: 1.0 },
        { value: '3d', label: '3 Days Weekend Package (-10%)', mult: 2.7 },
        { value: '7d', label: '7 Days Weekly VIP Rate (-20%)', mult: 5.6 },
        { value: '30d', label: 'Monthly Executive Lease (-35%)', mult: 19.5 }
      ],
      ru: [
        { value: '1d', label: '1 сутки (250 км включено)', mult: 1.0 },
        { value: '3d', label: '3 дня Уикенд-пакет (-10%)', mult: 2.7 },
        { value: '7d', label: '7 дней Недельный VIP (-20%)', mult: 5.6 },
        { value: '30d', label: 'Месячная аренда (-35%)', mult: 19.5 }
      ],
      ar: [
        { value: '1d', label: 'يوم واحد (شامل 250 كم)', mult: 1.0 },
        { value: '3d', label: 'باقة 3 أيام (خصم 10%)', mult: 2.7 },
        { value: '7d', label: 'باقة أسبوعية VIP (خصم 20%)', mult: 5.6 },
        { value: '30d', label: 'إيجار شهري فاخر (خصم 35%)', mult: 19.5 }
      ]
    },
    extraField: {
      en: { label: 'Hotel / Delivery Address & License Country', placeholder: 'e.g. Atlantis The Royal · UK / GCC License' },
      ru: { label: 'Отель / Адрес доставки и страна прав', placeholder: 'Напр.: Address Downtown · Права РФ/Межд.' },
      ar: { label: 'اسم الفندق / عنوان التوصيل ونوع الرخصة', placeholder: 'مثال: فندق فورسيزونز · رخصة خليجية/دولية' }
    },
    categories: [
      { id: 'all', en: 'All Cars', ru: 'Все авто', ar: 'الكل' },
      { id: 'supercar', en: 'Supercars', ru: 'Суперкары', ar: 'سيارات رياضية' },
      { id: 'suv', en: 'Luxury SUVs', ru: 'Люкс SUV', ar: 'دفع رباعي فاخر' },
      { id: 'sedan', en: 'Grand Tourers', ru: 'Люкс-седаны', ar: 'سيدان فاخرة' }
    ],
    services: [
      { icon: 'zap', en: ['30-Min Delivery', 'Delivered spotless directly to your hotel lobby or terminal.'], ru: ['Доставка за 30 мин', 'Подаём идеально чистое авто к вашему отелю или в аэропорт.'], ar: ['توصيل خلال 30 دقيقة', 'توصيل فوري للسيارة إلى باب الفندق أو المطار.'] },
      { icon: 'shield-check', en: ['Full Insurance', 'Comprehensive GCC insurance & 24/7 roadside assistance included.'], ru: ['Полная страховка', 'КАСКО и круглосуточная техподдержка уже в стоимости.'], ar: ['تأمين شامل', 'تأمين شامل ومساعدة على الطريق على مدار الساعة.'] },
      { icon: 'key-round', en: ['No Hidden Fees', 'Transparent daily mileage, instant deposit release on return.'], ru: ['Без скрытых доплат', 'Прозрачный пробег и быстрый возврат депозита.'], ar: ['أسعار شفافة', 'بدون رسوم خفية واسترداد فوري للتأمين.'] },
      { icon: 'sparkles', en: ['2025–2026 Specs', 'Low-mileage flagship models in bespoke factory colors.'], ru: ['Модели 2025–2026', 'Только свежие флагманы с минимальным пробегом.'], ar: ['موديلات 2025–2026', 'أحدث الموديلات بألوان ومواصفات حصرية.'] }
    ],
    items: [
      {
        id: 'lambo-huracan',
        category: 'supercar',
        name: 'Lamborghini Huracán EVO',
        tag: { en: 'V10 Supercar', ru: 'Суперкар V10', ar: 'سوبركار V10' },
        specs: { en: '640 HP · 0–100 in 2.9s · 250 km/day', ru: '640 л.с. · 0–100 за 2.9с · 250 км/день', ar: '640 حصان · تسارع 2.9 ثانية · 250 كم/يوم' },
        baseUsd: 950,
        status: 'available',
        unitsLeft: 1,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Ready for 30-min delivery · Zero-scratch spec', ru: 'Готова к доставке за 30 мин', ar: 'جاهزة للتوصيل خلال 30 دقيقة' },
        image: '/images/rental-hero.jpg',
        model3d: '/models/huracan.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['250 km Daily Included', 'Free Hotel Delivery', 'Comprehensive Insurance', 'Apple CarPlay', 'Sport Exhaust Mode', '24/7 Concierge'],
          ru: ['250 км/сутки включено', 'Бесплатная доставка к отелю', 'Полная страховка', 'Apple CarPlay', 'Спортивный выхлоп', 'Поддержка 24/7'],
          ar: ['250 كم يومياً مجاناً', 'توصيل مجاني للفندق', 'تأمين شامل', 'Apple CarPlay', 'وضع القيادة الرياضي', 'دعم 24/7']
        }
      },
      {
        id: 'cullinan-bb',
        category: 'suv',
        name: 'Rolls-Royce Cullinan Black Badge',
        tag: { en: 'Ultra-Luxury SUV', ru: 'Ультра-люкс SUV', ar: 'دفع رباعي ملكي' },
        specs: { en: 'V12 · 600 HP · Bespoke Leather · Self-Drive', ru: 'V12 · 600 л.с. · Без водителя', ar: 'V12 · 600 حصان · قيادة ذاتية' },
        baseUsd: 1150,
        status: 'available',
        unitsLeft: 2,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Available now · Instant 20% lock', ru: 'Свободна сейчас · мгновенная бронь', ar: 'متاحة الآن · تثبيت فوري 20%' },
        image: '/images/car-cullinan.jpg',
        model3d: '/models/cullinan.glb',
        sketchfabId: '8a0f3e60f9f848c096f6e7849c36b4f0',
        amenities: {
          en: ['Starlight Headliner', '250 km/day Included', 'Free Airport Drop-off', 'Comprehensive Insurance', 'Massage Seats', 'No Hidden Charges'],
          ru: ['Потолок Звёздное небо', '250 км/день включено', 'Подача в аэропорт', 'Полная страховка', 'Массаж сидений', 'Прозрачный договор'],
          ar: ['سقف النجوم', '250 كم يومياً', 'توصيل للمطار مجاناً', 'تأمين شامل', 'مقاعد مساج', 'عقد شفاف']
        }
      },
      {
        id: 'maybach-self',
        category: 'sedan',
        name: 'Mercedes-Maybach S680',
        tag: { en: 'Grand Luxury', ru: 'Люкс-флагман', ar: 'سيدان فائقة الفخامة' },
        specs: { en: 'V12 Biturbo · 612 HP · Burmester 4D Audio', ru: 'V12 Biturbo · 612 л.с. · Burmester 4D', ar: 'V12 تيربو · 612 حصان · نظام صوتي 4D' },
        baseUsd: 680,
        status: 'booked',
        unitsLeft: 0,
        returnOffsetDays: 1,
        returnTime: '19:00',
        nextFreeTime: '20:00',
        note: { en: '3-day VIP Tourist Rental', ru: 'В аренде на 3 дня', ar: 'محجوزة لمدة 3 أيام' },
        image: '/images/hero-maybach.jpg',
        model3d: '/models/maybach.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Burmester 4D Surround', 'Ambient 64-Color Cabin', 'Free Hotel Delivery', 'Full Insurance', '360° Park Cameras', '24/7 Support'],
          ru: ['Звук Burmester 4D', 'Подсветка 64 цвета', 'Доставка к отелю', 'Полная страховка', 'Камеры 360°', 'Поддержка 24/7'],
          ar: ['نظام صوتي Burmester 4D', 'إضاءة محيطية 64 لون', 'توصيل مجاني للفندق', 'تأمين شامل', 'كاميرات 360°', 'دعم 24/7']
        }
      },
      {
        id: 'bmw-760i',
        category: 'sedan',
        name: 'BMW 760i xDrive M-Sport',
        tag: { en: 'Executive Drive', ru: 'Бизнес-спорт', ar: 'أداء وفخامة' },
        specs: { en: 'V8 · 544 HP · Crystal Headlights · 2025', ru: 'V8 · 544 л.с. · Хрустальная оптика · 2025', ar: 'V8 · 544 حصان · مصابيح كريستال · 2025' },
        baseUsd: 490,
        status: 'available',
        unitsLeft: 2,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Ready in showroom · Instant pickup', ru: 'Готова в шоуруме · быстрая выдача', ar: 'جاهزة في المعرض · استلام فوري' },
        image: '/images/story-bmw.jpg',
        model3d: '/models/bmw7.glb',
        sketchfabId: 'a0b6c5f5d1a949d6a0a56a92f9c5b222',
        amenities: {
          en: ['Bowers & Wilkins Audio', '250 km/day Included', 'Free City Delivery', 'Full Insurance', 'Heads-Up Display', 'Instant Deposit Release'],
          ru: ['Аудио Bowers & Wilkins', '250 км/день', 'Бесплатная подача', 'Полная страховка', 'Проекция на стекло', 'Быстрый возврат депозита'],
          ar: ['صوتيات Bowers & Wilkins', '250 كم يومياً', 'توصيل مجاني', 'تأمين شامل', 'شاشة عرض أمامية', 'استرداد سريع للتأمين']
        }
      }
    ]
  },

  yacht: {
    id: 'yacht',
    themeClass: 'theme-ocean',
    soundMode: 'ocean',
    defaultBrand: 'AZURE SUPERYACHTS',
    heroImage: '/images/yacht-hero.jpg',
    storyImage: '/images/yacht-hero.jpg',
    unitLabel: { en: '/ hour', ru: '/ час', ar: '/ ساعة' },
    badge: { en: 'Private Yacht Charter · Live Ocean Soundscape', ru: 'Приватные яхты VIP · Атмосфера океана', ar: 'تأجير يخوت فاخرة · أجواء البحر الحية' },
    heroTitle: {
      en: 'Sail beyond the horizon on private superyachts',
      ru: 'Роскошные морские круизы на приватных яхтах',
      ar: 'أبحر نحو الفخامة على متن أفخم اليخوت الخاصة'
    },
    heroSub: {
      en: 'Bespoke sunset cruises, private island anchorages, and red-carpet celebrations with licensed captain, 5-star hospitality crew, live BBQ, and water toys.',
      ru: 'Закатные круизы, закрытые вечеринки и морские прогулки с лицензированным капитаном, экипажем 5*, живым грилем и гидроциклами.',
      ar: 'رحلات غروب ساحرة وحفلات خاصة على متن يخوت فاخرة مع قبطان مرخص، طاقم ضيافة 5 نجوم، شواء حي وألعاب مائية.'
    },
    durations: {
      en: [
        { value: '2h', label: '2 Hours Golden Sunset Cruise', mult: 2.0 },
        { value: '4h', label: '4 Hours Signature Coastal Tour (-10%)', mult: 3.6 },
        { value: '6h', label: '6 Hours Island Anchor & Swim (-15%)', mult: 5.1 },
        { value: '8h', label: '8 Hours Full Day Superyacht (-20%)', mult: 6.4 }
      ],
      ru: [
        { value: '2h', label: '2 часа — Закатный круиз', mult: 2.0 },
        { value: '4h', label: '4 часа — Морская прогулка (-10%)', mult: 3.6 },
        { value: '6h', label: '6 часов — Купание и острова (-15%)', mult: 5.1 },
        { value: '8h', label: '8 часов — Полный день на яхте (-20%)', mult: 6.4 }
      ],
      ar: [
        { value: '2h', label: 'ساعتان — رحلة الغروب الذهبي', mult: 2.0 },
        { value: '4h', label: '4 ساعات — جولة بحرية فاخرة (خصم 10%)', mult: 3.6 },
        { value: '6h', label: '6 ساعات — سباحة وجزر خاصة (خصم 15%)', mult: 5.1 },
        { value: '8h', label: '8 ساعات — يوم كامل على اليخت (خصم 20%)', mult: 6.4 }
      ]
    },
    extraField: {
      en: { label: 'Guests Count & Add-ons (Chef / Jet Ski / DJ)', placeholder: 'e.g. 14 guests · Sunset BBQ + 2 Jet Skis' },
      ru: { label: 'Кол-во гостей и опции (Шеф / Гидроцикл / DJ)', placeholder: 'Напр.: 14 гостей · Живой гриль + гидроцикл' },
      ar: { label: 'عدد الضيوف والإضافات (شيف / جيت سكي / دي جي)', placeholder: 'مثال: 14 ضيف · شواء خاص + 2 جيت سكي' }
    },
    categories: [
      { id: 'all', en: 'All Yachts', ru: 'Все яхты', ar: 'كل اليخوت' },
      { id: 'superyacht', en: 'Superyachts 85ft+', ru: 'Суперяхты 85ft+', ar: 'يخوت عملاقة +85 قدم' },
      { id: 'flybridge', en: 'Flybridge 55–75ft', ru: 'Флайбридж 55–75ft', ar: 'فلاي بريدج 55-75 قدم' },
      { id: 'sport', en: 'Day Cruisers', ru: 'Спорт-круизёры', ar: 'يخوت يومية سريعة' }
    ],
    services: [
      { icon: 'anchor', en: ['Captain & 5* Crew', 'Licensed marine captain, stewardesses, fuel & soft drinks included.'], ru: ['Капитан и экипаж 5*', 'Лицензированный капитан, стюардессы, топливо и напитки включены.'], ar: ['قبطان وطاقم 5 نجوم', 'قبطان مرخص وطاقم ضيافة والوقود والمشروبات مشمولة.'] },
      { icon: 'waves', en: ['Water Toys & Jet Skis', 'Seabob, Jet Ski, inflatable sea pool & paddleboards on board.'], ru: ['Водные развлечения', 'Гидроциклы, Seabob, морской бассейн и сапборды на борту.'], ar: ['ألعاب مائية وجيت سكي', 'جيت سكي وسي بوب ومسبح بحري عائم على متن اليخت.'] },
      { icon: 'utensils', en: ['Private Chef & Live BBQ', 'Fresh seafood grill, sushi platters & bespoke event catering.'], ru: ['Личный шеф и BBQ', 'Свежие морепродукты на гриле, суши-сеты и VIP-кейтеринг.'], ar: ['شيف خاص وشواء حي', 'مأكولات بحرية طازجة وبوفيه فاخر للمناسبات الخاصة.'] },
      { icon: 'music', en: ['Sunset & Red-Carpet Events', 'Club-grade JL Audio, underwater LED lights & yacht decor.'], ru: ['Вечеринки и закаты', 'Клубный звук JL Audio, подводная LED-подсветка и декор.'], ar: ['حفلات الغروب والمناسبات', 'نظام صوتي فاخر وإضاءة تحت الماء وتجهيز للحفلات.'] }
    ],
    items: [
      {
        id: 'majesty-85',
        category: 'superyacht',
        name: 'Majesty 85ft Superyacht',
        tag: { en: 'Up to 35 Guests', ru: 'До 35 гостей', ar: 'حتى 35 ضيف' },
        specs: { en: '85 ft · 4 Cabins · Jacuzzi Flybridge · 4 Crew', ru: '85 футов · 4 каюты · Джакузи · 4 члена экипажа', ar: '85 قدم · 4 كبائن · جاكوزي · طاقم من 4 أفراد' },
        baseUsd: 480,
        status: 'available',
        unitsLeft: 1,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Docked at VIP Berth · Ready for sunset sail', ru: 'У причала VIP · свободна на закат', ar: 'جاهز في المرسى لرحلة الغروب اليوم' },
        image: '/images/yacht-hero.jpg',
        model3d: '/models/yacht85.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Deck Jacuzzi', '4 Luxury Cabins', 'Captain & 3 Crew', 'JL Audio Sound System', 'Underwater Blue LEDs', 'Fresh Towels & Ice'],
          ru: ['Джакузи на палубе', '4 люкс-каюты', 'Капитан и 3 экипажа', 'Звук JL Audio', 'Подводная LED-подсветка', 'Полотенца, лёд, напитки'],
          ar: ['جاكوزي على السطح', '4 كبائن فاخرة', 'قبطان وطاقم كامل', 'نظام صوتي JL Audio', 'إضاءة زرقاء تحت الماء', 'مناشف ومشروبات مبردة']
        }
      },
      {
        id: 'sunseeker-100',
        category: 'superyacht',
        name: 'Sunseeker 100ft Royal',
        tag: { en: 'Up to 50 Guests', ru: 'До 50 гостей', ar: 'حتى 50 ضيف' },
        specs: { en: '100 ft · 5 Suites · Beach Club Deck · 5 Crew', ru: '100 футов · 5 кают · Beach Club · 5 экипажа', ar: '100 قدم · 5 أجنحة · نادي شاطئي · 5 طاقم' },
        baseUsd: 790,
        status: 'booked',
        unitsLeft: 0,
        returnOffsetDays: 1,
        returnTime: '20:00',
        nextFreeTime: '21:00',
        note: { en: 'Private Sunset Gala Charter', ru: 'Закрытый гала-круиз на закате', ar: 'حفل غروب خاص محجوز' },
        image: '/images/yacht-hero.jpg',
        model3d: '/models/yacht100.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Hydraulic Beach Club', '5 VIP Suites', 'Live BBQ Station', '5-Star Hospitality Crew', 'Seabob & Slide Ready', 'Red-Carpet Boarding'],
          ru: ['Пляжный клуб на корме', '5 VIP-кают', 'Гриль-станция', 'Экипаж 5*', 'Seabob и водная горка', 'Красная дорожка'],
          ar: ['منصة شاطئية هيدروليكية', '5 أجنحة VIP', 'محطة شواء حية', 'طاقم ضيافة 5 نجوم', 'ألعاب مائية وزلاجة', 'استقبال بالسجادة الحمراء']
        }
      },
      {
        id: 'azimut-68',
        category: 'flybridge',
        name: 'Azimut 68ft Italian Flybridge',
        tag: { en: 'Up to 22 Guests', ru: 'До 22 гостей', ar: 'حتى 22 ضيف' },
        specs: { en: '68 ft · 3 Cabins · Sun Deck Lounge · 3 Crew', ru: '68 футов · 3 каюты · Зона загара · 3 экипажа', ar: '68 قدم · 3 كبائن · صالة تشمس · 3 طاقم' },
        baseUsd: 340,
        status: 'available',
        unitsLeft: 2,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Most popular for families & sunset photos', ru: 'Хит для семей и фотосессий на закате', ar: 'الأكثر طلباً للعائلات ورحلات الغروب' },
        image: '/images/yacht-hero.jpg',
        model3d: '/models/azimut68.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Italian Interior', 'Panoramic Flybridge', 'Captain & 2 Crew', 'Electric BBQ Grill', 'Bluetooth DJ Deck', 'Soft Drinks & Ice'],
          ru: ['Итальянский интерьер', 'Панорамный флайбридж', 'Капитан и 2 экипажа', 'Электрогриль', 'Bluetooth-аудио', 'Вода, лёд, напитки'],
          ar: ['تصميم إيطالي فاخر', 'سطح علوي بانورامي', 'قبطان وطاقم', 'شواية كهربائية', 'نظام صوت بلوتوث', 'مشروبات باردة ومناشف']
        }
      },
      {
        id: 'riva-56',
        category: 'sport',
        name: 'Riva 56ft Rivale Cruiser',
        tag: { en: 'Up to 12 Guests', ru: 'До 12 гостей', ar: 'حتى 12 ضيف' },
        specs: { en: '56 ft · 38 Knots · Iconic Italian Wood Deck', ru: '56 футов · 38 узлов · Иконическая отделка Riva', ar: '56 قدم · 38 عقدة · تصميم ريفا الإيطالي' },
        baseUsd: 290,
        status: 'available',
        unitsLeft: 1,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Ready for romantic & VIP express cruise', ru: 'Идеальна для романтического круиза', ar: 'مثالي للرحلات الخاصة السريعة' },
        image: '/images/yacht-hero.jpg',
        model3d: '/models/riva56.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['High-Speed 38 Knots', 'Teak Sun Loungers', 'Private Cabin & AC', 'Captain & Steward', 'Swimming Platform', 'Complimentary Refreshments'],
          ru: ['Скорость до 38 узлов', 'Тиковая палуба', 'Каюта с климат-контролем', 'Капитан и стюард', 'Платформа для купания', 'Напитки включены'],
          ar: ['سرعة فائقة 38 عقدة', 'سطح خشب تيك فاخر', 'كابينة مكيفة', 'قبطان ومضيف', 'منصة سباحة', 'ضيافة ومشروبات مجانية']
        }
      }
    ]
  },

  stays: {
    id: 'stays',
    themeClass: 'theme-bronze',
    soundMode: 'lounge',
    defaultBrand: 'PALM ROYAL RESIDENCES',
    heroImage: '/images/stays-hero.jpg',
    storyImage: '/images/stays-hero.jpg',
    unitLabel: { en: '/ night', ru: '/ ночь', ar: '/ ليلة' },
    badge: { en: 'Private Villas & Penthouses · Direct Concierge', ru: 'Приватные виллы и пентхаусы · 24/7', ar: 'فلل خاصة وبنتهاوس فاخر · حجز مباشر' },
    heroTitle: {
      en: 'Private beachfront villas & sky penthouses',
      ru: 'Приватные виллы у моря и видовые пентхаусы',
      ar: 'فلل شاطئية خاصة وأجنحة بنتهاوس فاخرة'
    },
    heroSub: {
      en: 'Hand-picked ultra-luxury holiday homes, infinity-pool villas, and hotel residences with 24/7 private butler, chef service, and airport chauffeur.',
      ru: 'Эксклюзивные виллы с инфинити-бассейнами, пляжем и пентхаусы с личным батлером, шеф-поваром и трансфером из аэропорта.',
      ar: 'مجموعة مختارة من أرقى الفلل الشاطئية بمسبح خاص وأجنحة البنتهاوس مع خادم شخصي وشيف وتوصيل فاخر من المطار.'
    },
    durations: {
      en: [
        { value: '2n', label: '2 Nights Luxury Escape', mult: 2.0 },
        { value: '4n', label: '4 Nights Signature Stay (-8%)', mult: 3.68 },
        { value: '7n', label: '7 Nights Weekly Villa Rate (-15%)', mult: 5.95 },
        { value: '14n', label: '14 Nights Extended Residence (-25%)', mult: 10.5 }
      ],
      ru: [
        { value: '2n', label: '2 ночи — Уикенд-отдых', mult: 2.0 },
        { value: '4n', label: '4 ночи — Комфорт-тур (-8%)', mult: 3.68 },
        { value: '7n', label: '7 ночей — Недельный тариф (-15%)', mult: 5.95 },
        { value: '14n', label: '14 ночей — Длительное проживание (-25%)', mult: 10.5 }
      ],
      ar: [
        { value: '2n', label: 'ليلتان — إقامة فاخرة', mult: 2.0 },
        { value: '4n', label: '4 ليالٍ — باقة مميزة (خصم 8%)', mult: 3.68 },
        { value: '7n', label: '7 ليالٍ — سعر أسبوعي (خصم 15%)', mult: 5.95 },
        { value: '14n', label: '14 ليلة — إقامة طويلة (خصم 25%)', mult: 10.5 }
      ]
    },
    extraField: {
      en: { label: 'Guests Count & Special Requests (Butler / Chef)', placeholder: 'e.g. 6 guests · Late check-in + Airport S-Class' },
      ru: { label: 'Гости и пожелания (Батлер / Шеф / Трансфер)', placeholder: 'Напр.: 6 гостей · Поздний заезд + трансфер' },
      ar: { label: 'عدد الضيوف والطلبات الخاصة (شيف / توصيل)', placeholder: 'مثال: 6 ضيوف · تسجيل دخول متأخر + توصيل مطار' }
    },
    categories: [
      { id: 'all', en: 'All Stays', ru: 'Все объекты', ar: 'الكل' },
      { id: 'villa', en: 'Beachfront Villas', ru: 'Виллы у моря', ar: 'فلل شاطئية' },
      { id: 'penthouse', en: 'Sky Penthouses', ru: 'Пентхаусы', ar: 'بنتهاوس' },
      { id: 'resort', en: 'Desert & Private Suites', ru: 'Резиденции', ar: 'أجنحة ومنتجعات' }
    ],
    services: [
      { icon: 'home', en: ['Direct Owner Rates', 'Save 15–20% vs booking portals with instant confirmation.'], ru: ['Цены без комиссий', 'Экономия 15–20% без наценок агрегаторов.'], ar: ['أسعار مباشرة بدون عمولة', 'وفّر حتى 20% مقارنة بمواقع الحجز مع تأكيد فوري.'] },
      { icon: 'sparkles', en: ['24/7 Private Butler', 'Daily housekeeping, breakfast chef & bespoke concierge.'], ru: ['Батлер 24/7', 'Ежедневная уборка, завтраки от шефа и консьерж.'], ar: ['خادم شخصي 24/7', 'تنظيف يومي وإفطار خاص وخدمة كونسيرج فاخرة.'] },
      { icon: 'plane-landing', en: ['VIP Airport Pickup', 'Complimentary luxury SUV transfer for 4+ night stays.'], ru: ['VIP-трансфер', 'Бесплатная встреча в аэропорту от 4 ночей.'], ar: ['توصيل مطار VIP', 'توصيل فاخر مجاني من المطار للإقامات 4 ليالٍ فأكثر.'] },
      { icon: 'shield-check', en: ['Verified & Private', 'Gated security, private beach access & heated pools.'], ru: ['Приватность и охрана', 'Закрытая территория, свой пляж и подогреваемый бассейн.'], ar: ['خصوصية وأمان تام', 'مجمع محروس، شاطئ خاص ومسبح مدفأ.'] }
    ],
    items: [
      {
        id: 'palm-villa-6br',
        category: 'villa',
        name: 'Signature 6BR Beachfront Villa',
        tag: { en: 'Private Beach & Pool', ru: 'Свой пляж и бассейн', ar: 'شاطئ ومسبح خاص' },
        specs: { en: '6 Bedrooms · 12 Guests · Heated Infinity Pool', ru: '6 спален · 12 гостей · Инфинити-бассейн', ar: '6 غرف نوم · 12 ضيف · مسبح إنفينيتي مدفأ' },
        baseUsd: 1650,
        status: 'available',
        unitsLeft: 1,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Available this week · Free airport Maybach', ru: 'Свободна на этой неделе · трансфер в подарок', ar: 'متاحة هذا الأسبوع · توصيل مطار مجاني' },
        image: '/images/stays-hero.jpg',
        model3d: '/models/villa.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Private Sand Beach', 'Heated Infinity Pool', 'Private Cinema Room', 'Daily Housekeeping', '24/7 Gated Security', 'Chef Kitchen'],
          ru: ['Собственный пляж', 'Подогреваемый бассейн', 'Домашний кинотеатр', 'Ежедневная уборка', 'Охрана 24/7', 'Кухня шеф-повара'],
          ar: ['شاطئ رملي خاص', 'مسبح إنفينيتي مدفأ', 'غرفة سينما خاصة', 'تنظيف يومي', 'أمن وحراسة 24/7', 'مطبخ شيف مجهز']
        }
      },
      {
        id: 'sky-penthouse-4br',
        category: 'penthouse',
        name: 'Skyline 4BR Infinity Penthouse',
        tag: { en: 'Panoramic 360° View', ru: 'Панорама 360°', ar: 'إطلالة بانورامية 360°' },
        specs: { en: '4 Suites · 8 Guests · Private Terrace Pool', ru: '4 спальни · 8 гостей · Бассейн на террасе', ar: '4 أجنحة · 8 ضيوف · مسبح على التراس' },
        baseUsd: 1120,
        status: 'booked',
        unitsLeft: 0,
        returnOffsetDays: 2,
        returnTime: '12:00',
        nextFreeTime: '15:00',
        note: { en: 'Executive Family Stay (Check-out in 2 days)', ru: 'Забронирован семьёй (выезд через 2 дня)', ar: 'محجوز لعائلة VIP (متاح بعد يومين)' },
        image: '/images/stays-hero.jpg',
        model3d: '/models/penthouse.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Private Elevator', 'Sky Terrace Pool', 'Smart Home Control', '5-Star Hotel Gym & Spa', 'Valet Parking', '24/7 Concierge'],
          ru: ['Личный лифт', 'Бассейн на террасе', 'Умный дом', 'SPA и фитнес 5*', 'Валет-паркинг', 'Консьерж 24/7'],
          ar: ['مصعد خاص', 'مسبح معلق على التراس', 'نظام منزل ذكي', 'سبا ونادي 5 نجوم', 'خدمة صف السيارات', 'كونسيرج 24/7']
        }
      },
      {
        id: 'desert-sanctuary',
        category: 'resort',
        name: 'Royal Pool Sanctuary Villa',
        tag: { en: 'Ultra-Private Retreat', ru: 'Приватный оазис', ar: 'منتجع خاص بالكامل' },
        specs: { en: '3 Suites · 6 Guests · Sunset Firepit & Spa', ru: '3 спальни · 6 гостей · Зона костра и SPA', ar: '3 أجنحة · 6 ضيوف · جلسة غروب وسبا' },
        baseUsd: 890,
        status: 'available',
        unitsLeft: 2,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: '100% walled privacy · Ideal for GCC families', ru: '100% приватность · идеально для семей', ar: 'خصوصية تامة 100% · مثالي للعائلات' },
        image: '/images/stays-hero.jpg',
        model3d: '/models/sanctuary.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['100% Private Pool', 'Private Majlis Lounge', 'In-Villa Breakfast', 'Private Spa Room', 'High-Speed Wi-Fi', 'Chauffeur On Call'],
          ru: ['Полностью закрытый бассейн', 'Приватный меджлис', 'Завтраки на вилле', 'Личный SPA', 'Быстрый Wi-Fi', 'Водитель по запросу'],
          ar: ['مسبح خاص محجوب 100%', 'مجلس فاخر خاص', 'إفطار داخل الفيلا', 'غرفة سبا خاصة', 'واي فاي فائق السرعة', 'سائق خاص عند الطلب']
        }
      },
      {
        id: 'marina-suite',
        category: 'penthouse',
        name: 'Waterfront Presidential Suite',
        tag: { en: 'Marina & Sea View', ru: 'Вид на марину и море', ar: 'إطلالة على المارينا والبحر' },
        specs: { en: '2 Suites · 4 Guests · Direct Yacht Pier Access', ru: '2 спальни · 4 гостя · Выход к яхт-причалу', ar: 'جناحان · 4 ضيوف · وصول مباشر للمرسى' },
        baseUsd: 540,
        status: 'available',
        unitsLeft: 3,
        returnOffsetDays: 0,
        returnTime: '',
        nextFreeTime: '',
        note: { en: 'Instant confirmation · Flexible check-in', ru: 'Мгновенное подтверждение · гибкий заезд', ar: 'تأكيد فوري · تسجيل دخول مرن' },
        image: '/images/stays-hero.jpg',
        model3d: '/models/suite.glb',
        sketchfabId: '6c667028f4d4406b992131846b8e30f6',
        amenities: {
          en: ['Panoramic Balcony', 'Direct Marina Access', '5-Star Pool & Beach', 'Nespresso & Minibar', 'Express Check-in', '24/7 Room Service'],
          ru: ['Панорамный балкон', 'Выход к марине', 'Пляж и бассейн 5*', 'Nespresso и бар', 'Экспресс-заезд', 'Рум-сервис 24/7'],
          ar: ['شرفة بانورامية', 'وصول مباشر للمارينا', 'شاطئ ومسبح 5 نجوم', 'قهوة فاخرة', 'دخول سريع', 'خدمة غرف 24/7']
        }
      }
    ]
  }
};
