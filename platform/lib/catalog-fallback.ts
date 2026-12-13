// ============================================================
// GCC 4-in-1 Live Catalog & Market Configuration
// Used both as server-side fallback (before Supabase DB seeding / URL pitch mode)
// and for multi-market currency, VAT, duration, and localization rules.
// ============================================================
import type { Lang, MarketId, NicheId, DurationOption } from '@/lib/types/database'
import { getCurrencyDivisor } from '@/lib/utils/price'

export interface MarketConfig {
  id: MarketId
  city: Record<Lang, string>
  country: Record<Lang, string>
  hub: Record<NicheId, Record<Lang, string>>
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  usdRate: number // 1 USD in local currency (e.g. 3.67 AED, 0.385 OMR)
  vatRate: number // e.g. 0.05 UAE, 0.15 KSA, 0.00 Qatar, 0.05 Oman
  airport: string
  phonePlaceholder: string
  defaultWhatsApp: string
  payBadges: string[]
}

export interface ItemVariant {
  id: string
  label: Record<Lang, string>
  colorHex: string
  status: 'available' | 'booked'
}

export interface CatalogItemView {
  id: string
  name: string
  category: string
  image: string
  baseUsd: number
  basePriceCents: number
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  vatRate: number
  capacityLabel: Record<Lang, string>
  tag: Record<Lang, string>
  specs: Record<Lang, string>
  amenities: Record<Lang, string[]>
  status: 'available' | 'booked'
  unitsAvailable: number
  nextFreeLabel?: Record<Lang, string>
  sketchfabId?: string
  variants: ItemVariant[]
}

export interface NicheConfig {
  id: NicheId
  defaultBrand: string
  badge: Record<Lang, string>
  title: Record<Lang, string>
  subtitle: Record<Lang, string>
  unitLabel: Record<Lang, string>
  extraField: Record<Lang, { label: string; placeholder: string }>
  durations: DurationOption[]
}

export const MARKETS_CONFIG: Record<MarketId, MarketConfig> = {
  dubai: {
    id: 'dubai',
    city: { en: 'Dubai', ru: 'Дубай', ar: 'دبي' },
    country: { en: 'UAE', ru: 'ОАЭ', ar: 'الإمارات' },
    hub: {
      yacht: { en: 'Dubai Marina & Palm Jumeirah', ru: 'Дубай Марина и Палм-Джумейра', ar: 'دبي مارينا ونخلة جميرا' },
      chauffeur: { en: 'DXB / DWC VIP Terminal & DIFC', ru: 'VIP-терминал DXB / DWC и DIFC', ar: 'مطار دبي DXB ومركز دبي المالي' },
      rental: { en: 'Downtown Dubai & Palm Delivery', ru: 'Доставка: Даунтаун и Палм-Джумейра', ar: 'وسط مدينة دبي ونخلة جميرا' },
      stays: { en: 'Palm Jumeirah & Downtown Skyline', ru: 'Палм-Джумейра и Даунтаун', ar: 'نخلة جميرا ووسط دبي' },
    },
    currency: 'AED',
    usdRate: 3.67,
    vatRate: 0.05,
    airport: 'DXB / DWC',
    phonePlaceholder: '+971 50 123 4567',
    defaultWhatsApp: '971500000000',
    payBadges: ['Ziina UAE', 'Apple Pay', 'Visa / MC', 'USDT TRC20'],
  },
  riyadh: {
    id: 'riyadh',
    city: { en: 'Riyadh', ru: 'Эр-Рияд', ar: 'الرياض' },
    country: { en: 'Saudi Arabia', ru: 'Саудовская Аравия', ar: 'السعودية' },
    hub: {
      yacht: { en: 'Red Sea & Diplomatic Coastal Charter', ru: 'Красное море · VIP чартер', ar: 'البحر الأحمر والرحلات الملكية' },
      chauffeur: { en: 'RUH Royal Terminal & KAFD', ru: 'Королевский терминал RUH и KAFD', ar: 'مطار الملك خالد RUH ومركز كافد' },
      rental: { en: 'KAFD, Olaya & Diriyah Delivery', ru: 'Доставка: KAFD, Олайя и Дирия', ar: 'كافد والعليا والدرعية' },
      stays: { en: 'Diriyah & Diplomatic Quarter Villas', ru: 'Виллы в Дирии и Дипломатическом квартале', ar: 'فلل الدرعية والحي الدبلوماسي' },
    },
    currency: 'SAR',
    usdRate: 3.75,
    vatRate: 0.15,
    airport: 'RUH',
    phonePlaceholder: '+966 50 123 4567',
    defaultWhatsApp: '966500000000',
    payBadges: ['Mada', 'Apple Pay', 'STC Pay', 'Visa / MC'],
  },
  jeddah: {
    id: 'jeddah',
    city: { en: 'Jeddah', ru: 'Джидда', ar: 'جدة' },
    country: { en: 'Saudi Arabia', ru: 'Саудовская Аравия', ar: 'السعودية' },
    hub: {
      yacht: { en: 'Jeddah Yacht Club & Red Sea Coral', ru: 'Яхт-клуб Джидды и Красное море', ar: 'نادي جدة لليخوت والبحر الأحمر' },
      chauffeur: { en: 'JED Terminal 1 & Makkah Haram VIP', ru: 'Терминал 1 JED и VIP Умра в Мекку', ar: 'مطار جدة الدولي وتوصيل الحرم المكي' },
      rental: { en: 'Jeddah Corniche & Red Sea Resorts', ru: 'Набережная Джидды и курорты', ar: 'كورنيش جدة ومنتجعات البحر الأحمر' },
      stays: { en: 'Obhur Creek & Red Sea Waterfront', ru: 'Залив Обхур и побережье Красного моря', ar: 'شرم أبحر وواجهة البحر الأحمر' },
    },
    currency: 'SAR',
    usdRate: 3.75,
    vatRate: 0.15,
    airport: 'JED',
    phonePlaceholder: '+966 55 123 4567',
    defaultWhatsApp: '966550000000',
    payBadges: ['Mada', 'Apple Pay', 'Moyasar', 'Visa / MC'],
  },
  doha: {
    id: 'doha',
    city: { en: 'Doha', ru: 'Доха', ar: 'الدوحة' },
    country: { en: 'Qatar', ru: 'Катар', ar: 'قطر' },
    hub: {
      yacht: { en: 'The Pearl-Qatar & Lusail Marina', ru: 'Перл-Катар и Лусаил Марина', ar: 'اللؤلؤة قطر ومارينا لوسيل' },
      chauffeur: { en: 'Hamad Int’l (DOH) & West Bay VIP', ru: 'Аэропорт Хамад (DOH) и Уэст-Бэй', ar: 'مطار حمد الدولي DOH والخليج الغربي' },
      rental: { en: 'The Pearl, Lusail & Msheireb', ru: 'Доставка: Перл, Лусаил и Мшейреб', ar: 'اللؤلؤة ولوسيل ومشيرب' },
      stays: { en: 'The Pearl-Qatar & Lusail Waterfront', ru: 'Перл-Катар и набережная Лусаила', ar: 'فلل اللؤلؤة وواجهة لوسيل البحرية' },
    },
    currency: 'QAR',
    usdRate: 3.64,
    vatRate: 0.0,
    airport: 'DOH',
    phonePlaceholder: '+974 5512 3456',
    defaultWhatsApp: '97455000000',
    payBadges: ['Apple Pay', 'QPay / Tap', 'Visa / MC', 'USDT TRC20'],
  },
  muscat: {
    id: 'muscat',
    city: { en: 'Muscat', ru: 'Маскат', ar: 'مسقط' },
    country: { en: 'Oman', ru: 'Оман', ar: 'عُمان' },
    hub: {
      yacht: { en: 'Al Mouj Marina & Daymaniyat Islands', ru: 'Аль-Мудж Марина и острова Дайманият', ar: 'مرسى الموج وجزر الديمانيات' },
      chauffeur: { en: 'Muscat Int’l (MCT) & Royal Opera', ru: 'Аэропорт Маскат (MCT) и Аль-Мудж', ar: 'مطار مسقط الدولي MCT ودار الأوبرا' },
      rental: { en: 'Al Mouj, Qurum & Jebel Akhdar SUV', ru: 'Аль-Мудж, Курум и Джебель-Ахдар', ar: 'الموج والقرم والجبل الأخضر' },
      stays: { en: 'Al Mouj Beachfront & Cliff Sanctuaries', ru: 'Побережье Аль-Мудж и горные резиденции', ar: 'شاطئ الموج والمنتجعات الخاصة' },
    },
    currency: 'OMR',
    usdRate: 0.385,
    vatRate: 0.05,
    airport: 'MCT',
    phonePlaceholder: '+968 9123 4567',
    defaultWhatsApp: '96890000000',
    payBadges: ['Thawani / OmanNet', 'Apple Pay', 'Visa / MC'],
  },
}

export const NICHES_CONFIG: Record<NicheId, NicheConfig> = {
  yacht: {
    id: 'yacht',
    defaultBrand: 'AZURE SUPERYACHTS',
    badge: {
      en: 'Private Marina Fleet · Instant Slot Lock',
      ru: 'Частный флот марины · Мгновенная бронь слота',
      ar: 'أسطول اليخوت الخاصة · حجز فوري ومؤكد',
    },
    title: {
      en: 'Private Yachts, Reserved Without Back-and-Forth.',
      ru: 'Частные яхты с мгновенной фиксацией времени.',
      ar: 'يخوت فاخرة خاصة، بتأكيد فوري وبدون انتظار.',
    },
    subtitle: {
      en: 'Live marina availability, licensed captain & crew included, and 20% instant deposit lock so your sunset slot is guaranteed.',
      ru: 'Реальное расписание причала, лицензированный капитан и экипаж включены. Фиксация слота депозитом 20% за 30 секунд.',
      ar: 'توفر مباشر في المرسى مع القبطان والطاقم بالكامل. ثبّت موعدك الآن بعربون 20% خلال 30 ثانية.',
    },
    unitLabel: { en: '/ hour', ru: '/ час', ar: '/ ساعة' },
    extraField: {
      en: { label: 'Guest count & occasion', placeholder: 'e.g. 14 guests, sunset birthday cruise' },
      ru: { label: 'Количество гостей и повод', placeholder: 'напр. 14 гостей, закатный круиз' },
      ar: { label: 'عدد الضيوف والمناسبة', placeholder: 'مثال: 14 ضيفاً، جولة بحرية وقت الغروب' },
    },
    durations: [
      { value: '2h', mult: 2, label: { en: '2 Hours Sunset Cruise', ru: '2 часа — закатный круиз', ar: 'ساعتان — رحلة الغروب' } },
      { value: '4h', mult: 3.6, label: { en: '4 Hours Signature Coastal (-10%)', ru: '4 часа — морской тур (-10%)', ar: '4 ساعات — جولة ساحلية (-10%)' } },
      { value: '6h', mult: 5.1, label: { en: '6 Hours Island Anchor (-15%)', ru: '6 часов — острова и купание (-15%)', ar: '6 ساعات — رسو وجزر (-15%)' } },
      { value: '8h', mult: 6.4, label: { en: '8 Hours Full Day Royal (-20%)', ru: '8 часов — полный VIP день (-20%)', ar: '8 ساعات — يوم ملكي كامل (-20%)' } },
    ],
  },
  chauffeur: {
    id: 'chauffeur',
    defaultBrand: 'ROYAL EXECUTIVE CHAUFFEUR',
    badge: {
      en: 'Protocol Chauffeurs · Airport & Intercity VIP',
      ru: 'VIP-водители · Аэропорт, бизнес и Умра',
      ar: 'سائق خاص لكبار الشخصيات · مطارات وعمرة VIP',
    },
    title: {
      en: 'First-Class Chauffeurs, Punctual to the Minute.',
      ru: 'Автомобили первого класса с персональным водителем.',
      ar: 'خدمة سائق خاص من الدرجة الأولى بدقة تامة.',
    },
    subtitle: {
      en: 'Flight-tracked VIP airport meet & greet, diplomatic protocol drivers, fuel & salik/tolls included with fixed transparent fares.',
      ru: 'Отслеживание рейса, встреча с табличкой в VIP-терминале, топливо и платные дороги включены. Фиксированный тариф без доплат.',
      ar: 'متابعة دقيقة للرحلات واستقبال خاص في المطار، شامل الوقود والرسوم بأسعار ثابتة وشفافة.',
    },
    unitLabel: { en: '/ package', ru: '/ тариф', ar: '/ باقة' },
    extraField: {
      en: { label: 'Flight number / Pickup & Drop-off', placeholder: 'e.g. EK 204 · Terminal 3 → Four Seasons' },
      ru: { label: 'Номер рейса / Маршрут подачи', placeholder: 'напр. EK 204 · Терминал 3 → Four Seasons' },
      ar: { label: 'رقم الرحلة / موقع الاستلام والوجهة', placeholder: 'مثال: رحلة SV102 — المطار إلى الفندق' },
    },
    durations: [
      { value: 'transfer', mult: 1, label: { en: 'VIP Airport / Point-to-Point Transfer', ru: 'VIP-трансфер (Аэропорт / Точка-Точка)', ar: 'توصيل المطار / وجهة لوجهة VIP' } },
      { value: '5h', mult: 2.2, label: { en: '5 Hours Half-Day Chauffeur', ru: '5 часов — с водителем по городу', ar: '5 ساعات — سائق خاص نصف يوم' } },
      { value: '10h', mult: 3.8, label: { en: '10 Hours Full-Day Executive (-15%)', ru: '10 часов — полный бизнес-день (-15%)', ar: '10 ساعات — يوم عمل كامل (-15%)' } },
      { value: 'intercity', mult: 4.5, label: { en: 'Intercity / Umrah Royal Trip', ru: 'Межгород / VIP поездка (Мекка / Абу-Даби)', ar: 'رحلة بين المدن / عمرة ملكية خاصة' } },
    ],
  },
  rental: {
    id: 'rental',
    defaultBrand: 'VELOCE EXOTIC MOTORS',
    badge: {
      en: 'Exotic Supercar Fleet · 30-Min Hotel Delivery',
      ru: 'Суперкары без посредников · Подача к отелю за 30 мин',
      ar: 'أسطول السيارات الخارقة · توصيل للفندق خلال 30 دقيقة',
    },
    title: {
      en: 'Drive Icons. Delivered Straight to Your Valet.',
      ru: 'Легендарные суперкары с подачей прямо к вашему отелю.',
      ar: 'قُد أفخم السيارات الخارقة بتوصيل فوري إلى فندقك.',
    },
    subtitle: {
      en: 'Comprehensive insurance included, transparent daily kilometer allowance, zero hidden broker markups, instant 20% slot lock.',
      ru: 'Полная страховка включена, честный суточный пробег без скрытых комиссий брокеров. Моментальная бронь автомобиля онлайн.',
      ar: 'تأمين شامل، كيلومترات يومية واضحة بدون أي رسوم مخفية، وتثبيت فوري للسيارة بعربون 20%.',
    },
    unitLabel: { en: '/ day', ru: '/ сутки', ar: '/ يوم' },
    extraField: {
      en: { label: 'Delivery hotel / terminal', placeholder: 'e.g. Bulgari Resort Valet or Airport T3' },
      ru: { label: 'Отель или терминал подачи', placeholder: 'напр. Bulgari Resort или Терминал 3' },
      ar: { label: 'فندق التوصيل أو مبنى المطار', placeholder: 'مثال: فندق بولغري أو صالة المطار رقم 3' },
    },
    durations: [
      { value: '1d', mult: 1, label: { en: '1 Day (250 km + Full Insurance)', ru: '1 сутки (250 км + полная страховка)', ar: 'يوم واحد (250 كم + تأمين شامل)' } },
      { value: '3d', mult: 2.7, label: { en: '3 Days Weekend Package (-10%)', ru: '3 суток — уикенд пакет (-10%)', ar: '3 أيام — باقة نهاية الأسبوع (-10%)' } },
      { value: '7d', mult: 5.6, label: { en: '7 Days Weekly VIP (-20%)', ru: '7 суток — недельный VIP (-20%)', ar: '7 أيام — باقة أسبوعية خاصة (-20%)' } },
    ],
  },
  stays: {
    id: 'stays',
    defaultBrand: 'MAISON PRIVÉE RESIDENCES',
    badge: {
      en: 'Private Villas & Penthouses · 24/7 Butler Desk',
      ru: 'Приватные виллы и пентхаусы · Консьерж 24/7',
      ar: 'فلل وبنتهاوس خاصة · خدمة كبير الخدم 24/7',
    },
    title: {
      en: 'Private Sanctuaries Above the Coastline.',
      ru: 'Приватные резиденции и виллы первой линии.',
      ar: 'ملاذات سكنية خاصة بإطلالات بحرية استثنائية.',
    },
    subtitle: {
      en: 'Handpicked beachfront villas, sky penthouses, and desert pool sanctuaries with daily housekeeping and private chef on request.',
      ru: 'Отобранные пляжные виллы, видовые пентхаусы и уединённые резиденции в пустыне с ежедневным сервисом и личным шеф-поваром.',
      ar: 'فلل شاطئية خاصة وبنتهاوس بإطلالة بانورامية ومنتجعات صحراوية بمسبح خاص وضيافة متكاملة.',
    },
    unitLabel: { en: '/ night', ru: '/ ночь', ar: '/ ليلة' },
    extraField: {
      en: { label: 'Guests & arrival preferences', placeholder: 'e.g. 6 adults, early check-in + airport pickup' },
      ru: { label: 'Гости и пожелания к заезду', placeholder: 'напр. 6 гостей, ранний заезд + трансфер' },
      ar: { label: 'عدد الضيوف وطلبات الوصول', placeholder: 'مثال: 6 ضيوف، تسجيل دخول مبكر واستقبال مطار' },
    },
    durations: [
      { value: '1n', mult: 1, label: { en: '1 Night Private Stay', ru: '1 ночь', ar: 'ليلة واحدة' } },
      { value: '3n', mult: 2.85, label: { en: '3 Nights Escape (-5%)', ru: '3 ночи — отдых (-5%)', ar: '3 ليالٍ (-5%)' } },
      { value: '7n', mult: 6.3, label: { en: '7 Nights Weekly Residence (-10%)', ru: '7 ночей — резиденция (-10%)', ar: '7 ليالٍ — إقامة أسبوعية (-10%)' } },
    ],
  },
}

interface RawItemSeed {
  id: string
  name: string
  category: string
  image: string
  dohaImage?: string
  baseUsd: number
  capacityLabel: Record<Lang, string>
  tag: Record<Lang, string>
  specs: Record<Lang, string>
  amenities: Record<Lang, string[]>
  status: 'available' | 'booked'
  unitsAvailable: number
  nextFreeLabel?: Record<Lang, string>
  sketchfabId?: string
}

const RAW_ITEMS_BY_NICHE: Record<NicheId, RawItemSeed[]> = {
  yacht: [
    {
      id: 'yacht-majesty-85',
      name: 'Majesty 85ft Superyacht',
      category: 'superyacht',
      image: '/images/yacht-hero.webp',
      baseUsd: 480,
      capacityLabel: { en: 'Up to 35 guests', ru: 'До 35 гостей', ar: 'حتى 35 ضيفاً' },
      tag: { en: 'Flagship Jacuzzi Deck', ru: 'Флагман с джакузи', ar: 'اليخت الرئيسي مع جاكوزي' },
      specs: {
        en: '85 ft · 4 VIP cabins · Flybridge jacuzzi · Captain & 3 crew',
        ru: '85 футов · 4 VIP каюты · Джакузи на флайбридже · Капитан и 3 члена экипажа',
        ar: '85 قدماً · 4 كبائن ملكية · جاكوزي علوي · قبطان وطاقم من 3 أفراد',
      },
      amenities: {
        en: ['Licensed Captain & Crew', 'Flybridge Jacuzzi', 'Bose Marine Sound', 'Soft Drinks, Ice & Towels'],
        ru: ['Капитан и экипаж', 'Джакузи на палубе', 'Премиум звук Bose', 'Напитки, лёд и полотенца'],
        ar: ['قبطان وطاقم مرخص', 'جاكوزي على السطح', 'نظام صوتي فاخر', 'مشروبات باردة ومناشف'],
      },
      status: 'available',
      unitsAvailable: 1,
      sketchfabId: '6b0c0156e4e74df585925fb5a722a1b2',
    },
    {
      id: 'yacht-sunseeker-100',
      name: 'Sunseeker 100ft Royal',
      category: 'superyacht',
      image: '/images/yacht-sunseeker.webp',
      baseUsd: 780,
      capacityLabel: { en: 'Up to 50 guests', ru: 'До 50 гостей', ar: 'حتى 50 ضيفاً' },
      tag: { en: 'Royal Event Charter', ru: 'Королевский чартер', ar: 'يخت المناسبات الملكية' },
      specs: {
        en: '100 ft · 5 suites · Private dining saloon · Jet ski platform',
        ru: '100 футов · 5 люкс-кают · Банкетный салон · Гидроцикл на борту',
        ar: '100 قدم · 5 أجنحة فاخرة · صالة طعام ملكية · منصة جيت سكي',
      },
      amenities: {
        en: ['5 En-Suite Staterooms', 'Live BBQ & Butler Station', 'Hydraulic Swim Deck'],
        ru: ['5 кают с ванными', 'Гриль-бар и батлер', 'Гидравлическая платформа'],
        ar: ['5 أجنحة بحمامات خاصة', 'ركن شواء وضيافة', 'منصة سباحة هيدروليكية'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'yacht-azimut-68',
      name: 'Azimut 68ft Italian Flybridge',
      category: 'flybridge',
      image: '/images/yacht-azimut.webp',
      baseUsd: 340,
      capacityLabel: { en: 'Up to 22 guests', ru: 'До 22 гостей', ar: 'حتى 22 ضيفاً' },
      tag: { en: 'Most Booked Sunset Yacht', ru: 'Хит закатных круизов', ar: 'الأكثر طلباً لرحلات الغروب' },
      specs: {
        en: '68 ft · 3 cabins · Panoramic sun lounge · Seabob ready',
        ru: '68 футов · 3 каюты · Панорамный сан-дек · Итальянский дизайн',
        ar: '68 قدماً · 3 كبائن · صالة شمسية بانورامية · تصميم إيطالي',
      },
      amenities: {
        en: ['Italian Leather Saloon', 'Sunpad Lounge', 'Complimentary Refreshments'],
        ru: ['Итальянский кожаный салон', 'Шезлонги на носу', 'Прохладительные напитки'],
        ar: ['صالون جلد إيطالي', 'جلسة تشميس أمامية', 'ضيافة ومشروبات مجانية'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'yacht-riva-56',
      name: 'Riva 56ft Rivale Open',
      category: 'sport',
      image: '/images/yacht-riva.webp',
      baseUsd: 290,
      capacityLabel: { en: 'Up to 12 guests', ru: 'До 12 гостей', ar: 'حتى 12 ضيفاً' },
      tag: { en: 'Iconic Mahogany Cruiser', ru: 'Икона итальянского стиля', ar: 'أيقونة ريفا الإيطالية السريعة' },
      specs: {
        en: '56 ft · 38 knots · Handcrafted mahogany deck · Couples & VIP',
        ru: '56 футов · 38 узлов · Палуба из красного дерева · Для пар и VIP',
        ar: '56 قدماً · سرعة 38 عقدة · خشب ماهوجني فاخر · مثالي للأزواج',
      },
      amenities: {
        en: ['38-Knot Sport Performance', 'Champagne Chiller', 'Swim Ladder'],
        ru: ['Скорость до 38 узлов', 'Охладитель напитков', 'Купальная платформа'],
        ar: ['أداء رياضي سريع', 'مبرد مشروبات فاخر', 'منصة سباحة خلفية'],
      },
      status: 'booked',
      unitsAvailable: 0,
      nextFreeLabel: { en: 'Tomorrow · 10:00', ru: 'Завтра · 10:00', ar: 'غداً · 10:00' },
    },
  ],
  chauffeur: [
    {
      id: 'chauf-maybach-s680',
      name: 'Mercedes-Maybach S680 First Class',
      category: 'first-class',
      image: '/images/hero-maybach.webp',
      baseUsd: 210,
      capacityLabel: { en: 'Up to 3 VIP passengers', ru: 'До 3 VIP-пассажиров', ar: 'حتى 3 ركاب كبار الشخصيات' },
      tag: { en: 'Presidential Lounge', ru: 'Президентский класс', ar: 'الدرجة الرئاسية الأولى' },
      specs: {
        en: 'Reclining executive seats · Chauffeur in suit · Flight tracking & VIP sign',
        ru: 'Массажные кресла-оттоманки · Водитель в костюме · Встреча у трапа/выхода',
        ar: 'مقاعد خلفية مساج قابلة للإمالة · سائق رسمي · استقبال خاص في المطار',
      },
      amenities: {
        en: ['60-Min Free Airport Wait', 'Protocol Chauffeur', 'High-Speed Wi-Fi & Water'],
        ru: ['60 мин ожидания в аэропорту', 'Протокольный водитель', 'Wi-Fi и вода Fiji'],
        ar: ['انتظار مجاني 60 دقيقة بالمطار', 'سائق بروتوكول محترف', 'واي فاي وضيافة فاخرة'],
      },
      status: 'available',
      unitsAvailable: 2,
    },
    {
      id: 'chauf-cullinan-vip',
      name: 'Rolls-Royce Cullinan Black Badge',
      category: 'royal',
      image: '/images/car-cullinan.webp',
      baseUsd: 390,
      capacityLabel: { en: 'Up to 3 VIP passengers', ru: 'До 3 VIP-пассажиров', ar: 'حتى 3 ركاب VIP' },
      tag: { en: 'Starlight Royal Arrival', ru: 'Королевский выезд', ar: 'وصول ملكي بسقف النجوم' },
      specs: {
        en: 'Bespoke Starlight headliner · Coach doors · Diplomatic protocol driver',
        ru: 'Звёздное небо · Распашные двери · Дипломатический водитель',
        ar: 'سقف النجوم المضيء · أبواب ملكية · سائق خاص لكبار الزوار',
      },
      amenities: {
        en: ['Starlight Roof', 'Red-Carpet Door Service', 'Fuel & Salik Included'],
        ru: ['Потолок Starlight', 'Персональный консьерж', 'Топливо и Salik включены'],
        ar: ['سقف ستارلايت', 'خدمة فتح الأبواب الرسمية', 'شامل الوقود والرسوم'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'chauf-vclass-jet',
      name: 'Mercedes-Benz V-Class Maybach Edition',
      category: 'group-vip',
      image: '/images/car-vclass.webp',
      baseUsd: 165,
      capacityLabel: { en: 'Up to 6 passengers + 6 bags', ru: 'До 6 гостей + 6 чемоданов', ar: 'حتى 6 ركاب + 6 حقائب' },
      tag: { en: 'Private Jet Van & Umrah VIP', ru: 'Бизнес-шаттл / VIP семья', ar: 'فان رجال الأعمال والعائلات والعمرة' },
      specs: {
        en: 'Captain massage armchairs · Apple TV screen · Privacy partition',
        ru: 'Капитанские кресла с массажем · Экран Apple TV · Перегородка',
        ar: 'مقاعد كابتن مساج · شاشة ذكية · حاجز خصوصية مثالي للعائلات والعمرة',
      },
      amenities: {
        en: ['6XL Luggage Space', 'Child Seat on Request', 'Intercity & Haram Ready'],
        ru: ['Багажник на 6 чемоданов', 'Детское кресло бесплатно', 'Идеально для межгорода'],
        ar: ['مساحة لـ 6 حقائب كبيرة', 'مقعد أطفال عند الطلب', 'مرخص لرحلات العمرة والمدن'],
      },
      status: 'available',
      unitsAvailable: 3,
    },
    {
      id: 'chauf-bmw-i7',
      name: 'BMW 7 Series Theatre Lounge',
      category: 'executive',
      image: '/images/story-bmw.webp',
      baseUsd: 150,
      capacityLabel: { en: 'Up to 3 passengers', ru: 'До 3 пассажиров', ar: 'حتى 3 ركاب' },
      tag: { en: '8K Rear Cinema Suite', ru: 'Бизнес-седан с экраном 8K', ar: 'سيدان تنفيذي بشاشة سينما 8K' },
      specs: {
        en: '31" 8K Theatre Screen · Whisper-quiet cabin · Corporate roadshows',
        ru: 'Экран 31" 8K · Абсолютная тишина в салоне · Для деловых встреч',
        ar: 'شاشة خلفية 31 بوصة · مقصورة فائقة الهدوء · مثالي لرجال الأعمال',
      },
      amenities: {
        en: ['31" Cinema Display', 'Fast USB-C Charging', 'Fixed Price Guarantee'],
        ru: ['Киноэкран 31 дюйм', 'Быстрая зарядка', 'Фиксированная цена'],
        ar: ['شاشة سينما خلفية', 'شحن سريع للأجهزة', 'سعر ثابت ومضمون'],
      },
      status: 'available',
      unitsAvailable: 2,
    },
  ],
  rental: [
    {
      id: 'rent-huracan-evo',
      name: 'Lamborghini Huracán EVO Spyder',
      category: 'supercar',
      image: '/images/rental-lambo.webp',
      baseUsd: 890,
      capacityLabel: { en: '2 seats · V10 640 HP', ru: '2 места · V10 640 л.с.', ar: 'مقعدان · محرك V10 بقوة 640 حصان' },
      tag: { en: 'Naturally Aspirated V10', ru: 'Атмосферный V10 Spyder', ar: 'لامبورغيني سبايدر مكشوفة' },
      specs: {
        en: '0–100 km/h in 2.9s · Full insurance · 250 km/day · Free hotel delivery',
        ru: '0–100 км/ч за 2.9 с · Полная страховка · 250 км/сутки · Подача к отелю',
        ar: 'تسارع 2.9 ثانية · تأمين شامل · 250 كم يومياً · توصيل مجاني للفندق',
      },
      amenities: {
        en: ['Comprehensive Insurance', '30-Min Valet Delivery', 'No Hidden Broker Fees'],
        ru: ['Полное КАСКО включено', 'Подача за 30 минут', 'Без комиссий посредников'],
        ar: ['تأمين شامل معتمد', 'توصيل خلال 30 دقيقة', 'بدون عمولات وسطاء'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'rent-ferrari-f8',
      name: 'Ferrari F8 Tributo Spider',
      category: 'supercar',
      image: '/images/rental-ferrari.webp',
      baseUsd: 980,
      capacityLabel: { en: '2 seats · Twin-Turbo V8 720 HP', ru: '2 места · V8 720 л.с.', ar: 'مقعدان · 720 حصان تيربو مزدوج' },
      tag: { en: 'Maranello Masterpiece', ru: 'Шедевр из Маранелло', ar: 'تحفة فيراري الإيطالية' },
      specs: {
        en: 'Retractable hardtop · Carbon racing cockpit · 250 km/day included',
        ru: 'Складная жёсткая крыша · Карбоновый кокпит · 250 км/сутки включено',
        ar: 'سقف صلب قابل للطي · مقصورة كاربون فايبر · شامل 250 كم يومياً',
      },
      amenities: {
        en: ['Carbon Ceramic Brakes', 'Apple CarPlay', '24/7 Roadside Concierge'],
        ru: ['Карбон-керамика', 'Apple CarPlay', 'Поддержка 24/7'],
        ar: ['مكابح كاربون سيراميك', 'آبل كاربلاي', 'خدمة مساعدة VIP 24/7'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'rent-cullinan-black',
      name: 'Rolls-Royce Cullinan Black Badge',
      category: 'ultra-suv',
      image: '/images/car-cullinan.webp',
      baseUsd: 1190,
      capacityLabel: { en: '5 seats · V12 Twin-Turbo', ru: '5 мест · V12 Битурбо', ar: '5 مقاعد · محرك V12 فاخر' },
      tag: { en: 'Obsidian Black Badge', ru: 'Чёрный Black Badge', ar: 'بلاك بادج الملكية السوداء' },
      specs: {
        en: 'Self-drive or chauffeur option · Starlight ceiling · Mandarin leather',
        ru: 'За рулём или с водителем · Звёздное небо · Эксклюзивный салон',
        ar: 'قيادة ذاتية أو مع سائق · سقف النجوم · مقصورة جلدية فاخرة',
      },
      amenities: {
        en: ['VIP Airport Handover', 'Full Insurance Included', 'Zero Mileage Surprise'],
        ru: ['Выдача у VIP-терминала', 'Полная страховка', 'Прозрачный договор'],
        ar: ['تسليم مباشر في المطار', 'تأمين شامل', 'عقد رسمي واضح وشفاف'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'rent-huracan-coupe',
      name: 'Lamborghini Huracán Performante Edition',
      category: 'supercar',
      image: '/images/rental-hero.webp',
      baseUsd: 820,
      capacityLabel: { en: '2 seats · AWD Track Spec', ru: '2 места · Полный привод', ar: 'مقعدان · دفع رباعي رياضي' },
      tag: { en: 'High Demand Fleet Icon', ru: 'Высокий спрос', ar: 'الأعلى طلباً هذا الأسبوع' },
      specs: {
        en: 'Forged carbon aero · Alcantara cockpit · Instant next-slot lock',
        ru: 'Кованый карбон · Салон Алькантара · Доступна бронь на завтра',
        ar: 'جناح كاربون فايبر · مقصورة ألكانتارا · متاحة للحجز القادم',
      },
      amenities: {
        en: ['Forged Carbon Trim', 'Valet Drop-off', 'Instant Deposit Receipt'],
        ru: ['Пакет кованого карбона', 'Возврат у отеля', 'Мгновенный ваучер'],
        ar: ['تفاصيل كاربون أصلية', 'استلام من الفندق', 'إيصال حجز فوري'],
      },
      status: 'booked',
      unitsAvailable: 0,
      nextFreeLabel: { en: 'Tomorrow · 14:00', ru: 'Завтра · 14:00', ar: 'غداً · 14:00' },
    },
  ],
  stays: [
    {
      id: 'stay-beachfront-villa',
      name: 'Signature 6BR Private Beachfront Villa',
      category: 'beach-villa',
      image: '/images/stays-hero.webp',
      baseUsd: 1650,
      capacityLabel: { en: '12 guests · 6 en-suite bedrooms', ru: '12 гостей · 6 спален с ванными', ar: '12 ضيفاً · 6 غرف نوم ماستر' },
      tag: { en: 'Private Beach & Infinity Pool', ru: 'Личный пляж и инфинити-бассейн', ar: 'شاطئ خاص ومسبح إنفينيتي' },
      specs: {
        en: 'Direct private beach access · Heated infinity pool · Daily housekeeping & butler',
        ru: 'Прямой выход к частному пляжу · Подогреваемый бассейн · Батлер 24/7',
        ar: 'واجهة شاطئية خاصة مباشرة · مسبح إنفينيتي مدفأ · خدمة ضيافة يومية',
      },
      amenities: {
        en: ['Private Sandy Beach', 'Heated Infinity Pool', '24/7 Concierge & Security'],
        ru: ['Собственный пляж', 'Инфинити-бассейн', 'Охрана и консьерж 24/7'],
        ar: ['شاطئ رملي خاص', 'مسبح إنفينيتي خاص', 'أمن وكونسيرج على مدار الساعة'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'stay-sky-penthouse',
      name: 'Skyline 4BR Duplex Infinity Penthouse',
      category: 'penthouse',
      image: '/images/stays-penthouse.webp',
      dohaImage: '/images/stays-hero.webp',
      baseUsd: 1290,
      capacityLabel: { en: '8 guests · 4 bedrooms · Private elevator', ru: '8 гостей · 4 спальни · Личный лифт', ar: '8 ضيوف · 4 غرف · مصعد خاص' },
      tag: { en: '360° Terrace Pool Suite', ru: 'Панорамный пентхаус с бассейном', ar: 'بنتهاوس بانورامي بمسبح خاص' },
      specs: {
        en: 'Private sky plunge pool · Floor-to-ceiling skyline glass · Chauffeur arrival included',
        ru: 'Бассейн на террасе · Панорамное остекление · Включён VIP-трансфер из аэропорта',
        ar: 'مسبح خاص في التراس العلوي · إطلالة بانورامية 360 درجة · شامل استقبال المطار',
      },
      amenities: {
        en: ['Private Terrace Pool', 'Complimentary Airport Maybach', 'Smart Home Cinema'],
        ru: ['Бассейн на высоте', 'Трансфер из аэропорта', 'Домашний кинотеатр'],
        ar: ['مسبح علوي خاص', 'استقبال مطار مجاني', 'سينما منزلية ذكية'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
    {
      id: 'stay-waterfront-suite',
      name: 'Royal Marina 3BR Presidential Residence',
      category: 'residence',
      image: '/images/stays-marina.webp',
      dohaImage: '/images/stays-desert.webp',
      baseUsd: 890,
      capacityLabel: { en: '6 guests · 3 bedrooms · Marina terrace', ru: '6 гостей · 3 спальни · Терраса у воды', ar: '6 ضيوف · 3 غرف · تراس بحري' },
      tag: { en: 'Yacht Berth Access', ru: 'У причала яхт-клуба', ar: 'إطلالة مباشرة على المرسى' },
      specs: {
        en: 'Overlooking private marina promenade · Five-star hotel spa & beach club access',
        ru: 'Вид на яхтенную марину · Доступ к 5★ спа и пляжному клубу',
        ar: 'إطلالة ساحرة على المرسى · دخول مجاني للنادي الشاطئي والسبا 5 نجوم',
      },
      amenities: {
        en: ['5★ Beach Club Access', 'Chef-Ready Gaggenau Kitchen', 'Daily Breakfast Option'],
        ru: ['Доступ в 5★ Beach Club', 'Кухня Gaggenau', 'Завтрак по запросу'],
        ar: ['دخول النادي الشاطئي الفاخر', 'مطبخ متكامل فاخر', 'إفطار خاص عند الطلب'],
      },
      status: 'available',
      unitsAvailable: 2,
    },
    {
      id: 'stay-desert-sanctuary',
      name: 'Arabian Dunes Private Pool Sanctuary',
      category: 'sanctuary',
      image: '/images/stays-desert.webp',
      baseUsd: 1120,
      capacityLabel: { en: '4 guests · 2 royal pavilions', ru: '4 гостя · 2 королевских павильона', ar: '4 ضيوف · جناحان ملكيان مستقلان' },
      tag: { en: '100% Secluded Oasis', ru: '100% приватность в оазисе', ar: 'خصوصية تامة وسط الواحة الصحراوية' },
      specs: {
        en: 'Walled private courtyard pool · Stargazing firepit · Private gourmet dinner deck',
        ru: 'Закрытый бассейн в дюнах · Костровая лаунж-зона · Приватный ужин под звёздами',
        ar: 'مسبح خاص محاط بالخصوصية التامة · جلسة سمر تحت النجوم · عشاء خاص فاخر',
      },
      amenities: {
        en: ['Complete Privacy Architecture', 'Private Heated Pool', 'In-Villa Spa Rituals'],
        ru: ['Абсолютная уединённость', 'Тёплый приватный бассейн', 'Спа-ритуалы на вилле'],
        ar: ['تصميم يضمن الخصوصية التامة 100%', 'مسبح خاص مدفأ', 'جلسات سبا خاصة داخل الفيلا'],
      },
      status: 'available',
      unitsAvailable: 1,
    },
  ],
}

const ITEM_VARIANTS_MAP: Record<string, ItemVariant[]> = {
  // Yachts (Hull / Deck Editions)
  'yacht-majesty-85': [
    { id: 'pearl-white', colorHex: '#f5f5f0', status: 'available', label: { en: 'Pearl White #1', ru: 'Жемчужно-белая #1', ar: 'أبيض لؤلؤي #1' } },
    { id: 'champagne-gold', colorHex: '#d4b475', status: 'booked', label: { en: 'Champagne Gold #2', ru: 'Шампань #2', ar: 'ذهبي شامبين #2' } },
  ],
  'yacht-sunseeker-100': [
    { id: 'midnight-navy', colorHex: '#172554', status: 'booked', label: { en: 'Midnight Navy', ru: 'Тёмно-синяя', ar: 'أزرق ليلي' } },
    { id: 'classic-white', colorHex: '#f8fafc', status: 'available', label: { en: 'Classic White', ru: 'Классическая белая', ar: 'أبيض كلاسيكي' } },
  ],
  'yacht-azimut-68': [
    { id: 'italian-white', colorHex: '#f4f4f0', status: 'available', label: { en: 'Italian White', ru: 'Итальянская белая', ar: 'أبيض إيطالي' } },
    { id: 'silver-hull', colorHex: '#94a3b8', status: 'available', label: { en: 'Silver Metallic', ru: 'Серебристый металлик', ar: 'فضي ميتاليك' } },
  ],
  'yacht-riva-56': [
    { id: 'mahogany-classic', colorHex: '#7c2d12', status: 'booked', label: { en: 'Mahogany Classic', ru: 'Красное дерево', ar: 'ماهوجني كلاسيكي' } },
    { id: 'shark-grey', colorHex: '#64748b', status: 'available', label: { en: 'Shark Grey', ru: 'Серый Shark Grey', ar: 'رمادي ميتاليك' } },
  ],
  // Chauffeur (Car Colors & Fleet Units)
  'chauf-maybach-s680': [
    { id: 'obsidian-black-1', colorHex: '#111111', status: 'booked', label: { en: 'Obsidian Black #1', ru: 'Чёрный обсидиан #1', ar: 'أسود أوبسيديان #1' } },
    { id: 'obsidian-black-2', colorHex: '#262626', status: 'available', label: { en: 'Obsidian Black #2', ru: 'Чёрный обсидиан #2', ar: 'أسود أوبسيديان #2' } },
    { id: 'two-tone-silver', colorHex: '#cbd5e1', status: 'available', label: { en: 'Two-Tone Silver', ru: 'Двухцветный серебро', ar: 'فضي ملكي بلونين' } },
  ],
  'chauf-cullinan-vip': [
    { id: 'diamond-black', colorHex: '#0f172a', status: 'available', label: { en: 'Diamond Black', ru: 'Чёрный бриллиант', ar: 'أسود ماسي' } },
    { id: 'midnight-sapphire', colorHex: '#1e3a8a', status: 'available', label: { en: 'Midnight Sapphire', ru: 'Тёмный сапфир', ar: 'أزرق ياقوتي' } },
  ],
  'chauf-vclass-jet': [
    { id: 'black-vip-1', colorHex: '#171717', status: 'available', label: { en: 'Black VIP #1', ru: 'Чёрный VIP #1', ar: 'أسود VIP #1' } },
    { id: 'black-vip-2', colorHex: '#333333', status: 'available', label: { en: 'Black VIP #2', ru: 'Чёрный VIP #2', ar: 'أسود VIP #2' } },
    { id: 'pearl-white-vip', colorHex: '#f1f5f9', status: 'booked', label: { en: 'Pearl White', ru: 'Белый жемчуг', ar: 'أبيض لؤلؤي' } },
  ],
  'chauf-bmw-i7': [
    { id: 'black-sapphire', colorHex: '#18181b', status: 'available', label: { en: 'Black Sapphire', ru: 'Чёрный сапфир', ar: 'أسود سافير' } },
    { id: 'oxide-grey', colorHex: '#71717a', status: 'available', label: { en: 'Oxide Grey', ru: 'Серый оксид', ar: 'رمادي معدني' } },
  ],
  // Supercars (Multi-color Fleet — Black Booked, Red/Yellow Available!)
  'rent-huracan-evo': [
    { id: 'nero-black', colorHex: '#111111', status: 'booked', label: { en: 'Nero Black', ru: 'Чёрный', ar: 'أسود' } },
    { id: 'rosso-red', colorHex: '#dc2626', status: 'available', label: { en: 'Rosso Red', ru: 'Красный', ar: 'أحمر' } },
    { id: 'giallo-yellow', colorHex: '#eab308', status: 'available', label: { en: 'Giallo Yellow', ru: 'Жёлтый', ar: 'أصفر' } },
  ],
  'rent-ferrari-f8': [
    { id: 'rosso-corsa', colorHex: '#b91c1c', status: 'available', label: { en: 'Rosso Corsa Red', ru: 'Красный Rosso', ar: 'أحمر فيراري' } },
    { id: 'nero-daytona', colorHex: '#18181b', status: 'booked', label: { en: 'Nero Black', ru: 'Чёрный', ar: 'أسود دايتونا' } },
    { id: 'bianco-white', colorHex: '#f8fafc', status: 'available', label: { en: 'Bianco White', ru: 'Белый', ar: 'أبيض لؤلؤي' } },
  ],
  'rent-cullinan-black': [
    { id: 'obsidian-black', colorHex: '#0a0a0a', status: 'available', label: { en: 'Obsidian Black', ru: 'Чёрный обсидиан', ar: 'أسود أوبسيديان' } },
    { id: 'arctic-white', colorHex: '#f1f5f9', status: 'available', label: { en: 'Arctic White', ru: 'Арктический белый', ar: 'أبيض قطبي' } },
  ],
  'rent-huracan-coupe': [
    { id: 'verde-green', colorHex: '#16a34a', status: 'booked', label: { en: 'Verde Green', ru: 'Зелёный', ar: 'أخضر رياضي' } },
    { id: 'grigio-grey', colorHex: '#52525b', status: 'available', label: { en: 'Matte Grey', ru: 'Матовый серый', ar: 'رمادي مطفي' } },
  ],
  // Villas & Stays (Wings / Residences)
  'stay-beachfront-villa': [
    { id: 'villa-sunset', colorHex: '#d97706', status: 'available', label: { en: 'Villa A · Sunset', ru: 'Вилла A · Закат', ar: 'فيلا A · الغروب' } },
    { id: 'villa-lagoon', colorHex: '#0284c7', status: 'booked', label: { en: 'Villa B · Lagoon', ru: 'Вилла B · Лагуна', ar: 'فيلا B · البحيرة' } },
  ],
  'stay-sky-penthouse': [
    { id: 'penthouse-72a', colorHex: '#c9a96e', status: 'available', label: { en: 'Floor 72A', ru: 'Этаж 72A', ar: 'طابق 72A' } },
    { id: 'penthouse-74b', colorHex: '#334155', status: 'available', label: { en: 'Floor 74B', ru: 'Этаж 74B', ar: 'طابق 74B' } },
  ],
  'stay-waterfront-suite': [
    { id: 'suite-1801', colorHex: '#0d9488', status: 'available', label: { en: 'Suite 1801', ru: 'Люкс 1801', ar: 'جناح 1801' } },
    { id: 'suite-2104', colorHex: '#475569', status: 'booked', label: { en: 'Suite 2104', ru: 'Люкс 2104', ar: 'جناح 2104' } },
  ],
  'stay-desert-sanctuary': [
    { id: 'pavilion-east', colorHex: '#b45309', status: 'available', label: { en: 'East Dunes', ru: 'Восточный павильон', ar: 'الجناح الشرقي' } },
    { id: 'pavilion-west', colorHex: '#78350f', status: 'available', label: { en: 'West Oasis', ru: 'Западный оазис', ar: 'واحة الغرب' } },
  ],
}

export function convertUsdToMarketMinorUnits(
  usdAmount: number,
  marketId: MarketId
): number {
  const m = MARKETS_CONFIG[marketId] || MARKETS_CONFIG.dubai
  const divisor = getCurrencyDivisor(m.currency)
  const rawMajor = usdAmount * m.usdRate
  // Round major amount cleanly for luxury pricing display (e.g. nearest 5 or 10 for AED/SAR/QAR, nearest 1 for OMR)
  const cleanMajor =
    m.currency === 'OMR'
      ? Math.round(rawMajor)
      : Math.round(rawMajor / 10) * 10
  return cleanMajor * divisor
}

export function getFallbackCatalog(
  nicheInput?: string | null,
  marketInput?: string | null
): {
  market: MarketConfig
  niche: NicheConfig
  items: CatalogItemView[]
} {
  const nicheId: NicheId =
    nicheInput && nicheInput in NICHES_CONFIG
      ? (nicheInput as NicheId)
      : 'yacht'
  const marketId: MarketId =
    marketInput && marketInput in MARKETS_CONFIG
      ? (marketInput as MarketId)
      : 'dubai'

  const market = MARKETS_CONFIG[marketId]
  const niche = NICHES_CONFIG[nicheId]
  const seeds = RAW_ITEMS_BY_NICHE[nicheId]

  const items: CatalogItemView[] = seeds.map((seed) => {
    const variants: ItemVariant[] = ITEM_VARIANTS_MAP[seed.id] || [
      {
        id: 'standard',
        colorHex: '#18181b',
        status: seed.status,
        label: { en: 'Standard Edition', ru: 'Стандарт', ar: 'الإصدار الأساسي' },
      },
    ]
    const openCount = variants.filter((v) => v.status === 'available').length
    return {
      id: seed.id,
      name: seed.name,
      category: seed.category,
      image: marketId === 'doha' && seed.dohaImage ? seed.dohaImage : seed.image,
      baseUsd: seed.baseUsd,
      basePriceCents: convertUsdToMarketMinorUnits(seed.baseUsd, marketId),
      currency: market.currency,
      vatRate: market.vatRate,
      capacityLabel: seed.capacityLabel,
      tag: seed.tag,
      specs: seed.specs,
      amenities: seed.amenities,
      status: openCount > 0 ? 'available' : 'booked',
      unitsAvailable: openCount,
      nextFreeLabel: seed.nextFreeLabel,
      sketchfabId: seed.sketchfabId,
      variants,
    }
  })

  return { market, niche, items }
}

// Legacy exports preserved for compatibility
export const DEMO_OPERATOR = {
  brand: NICHES_CONFIG.yacht.defaultBrand,
  city: MARKETS_CONFIG.dubai.city,
  whatsapp: MARKETS_CONFIG.dubai.defaultWhatsApp,
}
export const DURATIONS = NICHES_CONFIG.yacht.durations
