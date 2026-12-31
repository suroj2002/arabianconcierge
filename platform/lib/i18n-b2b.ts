// ============================================================
// B2B SaaS Marketing Localization (EN / RU / AR)
// ============================================================
import type { Lang } from '@/lib/types/database'

export const B2B_COPY: Record<
  Lang,
  {
    navDemos: string
    navPricing: string
    navIntegrations: string
    navPartners: string
    navBookDemo: string
    heroEyebrow: string
    heroTitle: string
    heroSub: string
    ctaPrimary: string
    ctaSecondary: string
    demosTitle: string
    demosSub: string
    openDemo: string
    problemsTitle: string
    problems: Array<{ title: string; desc: string }>
    howTitle: string
    howSteps: Array<{ step: string; title: string; desc: string }>
    voiceChatTitle: string
    voiceChatSub: string
    voicePoints: string[]
    chatPoints: string[]
    bookingTitle: string
    bookingPoints: Array<{ title: string; desc: string }>
    whiteLabelTitle: string
    whiteLabelSub: string
    whiteLabelPoints: string[]
    langsTitle: string
    langsSub: string
    integrationsTitle: string
    integrationsSub: string
    pricingTitle: string
    pricingSub: string
    viewFullPricing: string
    faqTitle: string
    faqs: Array<{ q: string; a: string }>
    finalTitle: string
    finalSub: string
    footerTagline: string
  }
> = {
  en: {
    navDemos: 'Live Demos',
    navPricing: 'Pricing',
    navIntegrations: 'Integrations',
    navPartners: 'Partners',
    navBookDemo: 'Book Consultation',
    heroEyebrow: 'AI Concierge & Direct Booking Infrastructure for Luxury Operators',
    heroTitle: 'Turn After-Hours Enquiries Into Luxury Bookings',
    heroSub:
      'An AI concierge for luxury businesses that answers guest enquiries in English, Arabic and Russian, provides accurate quotes and helps collect booking deposits under your own brand.',
    ctaPrimary: 'Try Live Demo',
    ctaSecondary: 'Book a Free Consultation',
    demosTitle: 'Interactive Industry Demos',
    demosSub: 'Explore sample storefronts configured with realistic pricing, availability rules, and AI concierge.',
    openDemo: 'Open Live Demo',
    problemsTitle: 'Built for the Revenue Leaks Luxury Operators Face Daily',
    problems: [
      {
        title: 'After-Hours Lead Drop-Off',
        desc: 'High-intent guests message late at night across time zones. Without instant replies in their language, they book the next operator.',
      },
      {
        title: 'Manual Back-and-Forth Quotes',
        desc: 'Staff spend hours recalculating hourly packages, multi-day discounts, and regional VAT instead of closing reservations.',
      },
      {
        title: 'Double-Booking & Unverified Holds',
        desc: 'Unstructured WhatsApp chats lead to overlapping time slots and unpaid holds blocking prime inventory.',
      },
      {
        title: 'High Commission Dependency',
        desc: 'Relying solely on third-party aggregators erodes margins and keeps customer relationships away from your brand.',
      },
    ],
    howTitle: 'How It Works',
    howSteps: [
      {
        step: '01',
        title: 'Connect Fleet, Pricing & Rules',
        desc: 'Load your yachts, supercars, chauffeurs, or villas with exact rates, VAT rules, enabled add-ons, and cancellation terms.',
      },
      {
        step: '02',
        title: 'AI Qualifies & Quotes 24/7',
        desc: 'Guests speak via live Voice AI or text chat in EN, RU, or AR. Quotes come strictly from your server-side pricing rules.',
      },
      {
        step: '03',
        title: '20% Deposit Slot Lock',
        desc: 'Open slots are held for 15 minutes during checkout and locked upon verified card, Ziina, USDT TRC20, or operator confirmation.',
      },
    ],
    voiceChatTitle: 'Live Voice AI & Guardrailed Text Concierge',
    voiceChatSub: 'Consistent server-grounded answers with automatic escalation to your human manager whenever approval is needed.',
    voicePoints: [
      'Real-time browser voice concierge (WebRTC) in English, Russian, and Arabic',
      'Strict prepaid minute balance protection and 0-minute hard stop',
      'Full audio recording and transcript review inside your Admin Desk',
    ],
    chatPoints: [
      'Zero-hallucination catalog & VAT calculation grounding',
      'Disabled add-ons are never offered to guests',
      'Instant human handoff when custom discounts or exceptions arise',
    ],
    bookingTitle: 'Booking & Deposit Management Without Overlaps',
    bookingPoints: [
      {
        title: 'Time-Range Overlap & Buffer Protection',
        desc: 'Prevents overlapping hourly yacht or chauffeur slots and respects preparation buffers between trips.',
      },
      {
        title: 'Instant Booking or Request-to-Book',
        desc: 'Choose automated slot locking for verified inventory or operator-approved Request-to-Book for external fleets.',
      },
      {
        title: 'Separated Financial Flows',
        desc: 'Guest booking deposits route directly to the operator’s configured gateway; platform SaaS billing stays completely separate.',
      },
    ],
    whiteLabelTitle: '100% White-Label Under Your Brand & Domain',
    whiteLabelSub: 'Deploy as a dedicated storefront or drop onto your existing WordPress, Wix, Shopify, Tilda, or custom site.',
    whiteLabelPoints: [
      '1-line <script src=".../widget.js"> embed for existing websites',
      'Dedicated isolated instance option (Vercel or self-hosted Docker)',
      'Custom domain, logo, WhatsApp routing, and localized legal pages',
    ],
    langsTitle: 'Native English, Arabic (RTL) & Russian',
    langsSub: 'Serve international Gulf clientele smoothly with full right-to-left Arabic layout and localized currency formatting.',
    integrationsTitle: 'Payment, AI & Channel Integrations',
    integrationsSub: 'Transparent status of supported and pending integrations.',
    pricingTitle: 'Simple SaaS Plans + Optional Voice Packages',
    pricingSub: 'Clear separation between one-time setup, monthly platform access, and prepaid Voice AI minutes.',
    viewFullPricing: 'View Full Pricing',
    faqTitle: 'Frequently Asked Questions',
    faqs: [
      {
        q: 'Does this replace our existing website?',
        a: 'No. You can either use a dedicated white-label storefront or add our 1-line widget script to your existing website.',
      },
      {
        q: 'Where do customer booking deposits go?',
        a: 'Customer deposits go directly to your own configured payment gateway (Stripe, Ziina, payment link, or USDT TRC20 wallet), never mixed with platform fees.',
      },
      {
        q: 'Can the AI invent prices or promise unauthorized discounts?',
        a: 'No. All prices, taxes, and enabled add-ons are grounded on server-side rules, and exception requests hand off to your manager.',
      },
      {
        q: 'Is WhatsApp Cloud API live out of the box?',
        a: 'The WhatsApp Cloud API architecture and webhook are built in and marked Pending Configuration until your Meta Business account and credentials are approved.',
      },
    ],
    finalTitle: 'Ready to See It With Your Own Fleet?',
    finalSub: 'Try an interactive demo or request a free consultation tailored to your market.',
    footerTagline: 'B2B AI Concierge & Direct Booking Infrastructure',
  },
  ru: {
    navDemos: 'Демо',
    navPricing: 'Тарифы',
    navIntegrations: 'Интеграции',
    navPartners: 'Партнёрам',
    navBookDemo: 'Консультация',
    heroEyebrow: 'AI-консьерж и инфраструктура прямого бронирования для премиум-бизнеса',
    heroTitle: 'Превращайте ночные заявки в оплаченные бронирования',
    heroSub:
      'AI-консьерж для люксовых сервисов, который отвечает клиентам на английском, арабском и русском, делает точный расчёт с НДС и помогает принимать депозиты под вашим брендом.',
    ctaPrimary: 'Открыть живое демо',
    ctaSecondary: 'Бесплатная консультация',
    demosTitle: 'Интерактивные демо по направлениям',
    demosSub: 'Изучите демонстрационные витрины с примерами флота, расчётом налогов и AI-консьержем.',
    openDemo: 'Открыть демо',
    problemsTitle: 'Какие потери выручки решает платформа',
    problems: [
      {
        title: 'Потеря ночных и зарубежных заявок',
        desc: 'Гости пишут в разное время суток. Без быстрого ответа на родном языке клиент уходит к конкуренту.',
      },
      {
        title: 'Ручной пересчёт пакетов и НДС',
        desc: 'Менеджеры тратят часы на калькуляцию часов, скидок и регионального налога вместо закрытия сделок.',
      },
      {
        title: 'Двойные брони и накладки по времени',
        desc: 'Переписка в чатах приводит к пересечению слотов и неоплаченным удержаниям.',
      },
      {
        title: 'Зависимость от комиссий посредников',
        desc: 'Агрегаторы забирают маржу и оставляют клиента у себя, а не в вашей базе.',
      },
    ],
    howTitle: 'Как это работает',
    howSteps: [
      {
        step: '01',
        title: 'Загрузите флот, тарифы и правила',
        desc: 'Добавьте яхты, суперкары, авто с водителем или виллы, ставки НДС, доп. услуги и политику отмены.',
      },
      {
        step: '02',
        title: 'AI консультирует и считает 24/7',
        desc: 'Гости общаются голосом или в чате на EN, RU или AR строго по вашим серверным правилам.',
      },
      {
        step: '03',
        title: 'Фиксация слота депозитом 20%',
        desc: 'Слот удерживается на 15 минут при оплате и закрепляется после подтверждения картой, Ziina, USDT или оператором.',
      },
    ],
    voiceChatTitle: 'Голосовой AI и текстовый консьерж со строгими правилами',
    voiceChatSub: 'Точные ответы из вашей базы с передачей менеджеру при необходимости согласования.',
    voicePoints: [
      'Голосовой звонок прямо в браузере (WebRTC) на английском, русском и арабском',
      'Строгий контроль баланса минут и остановка при 0 минут',
      'Записи звонков, транскрипты и аналитика в админ-панели',
    ],
    chatPoints: [
      'Строгий расчёт цен, скидок и НДС без выдумок',
      'Выключенные доп. услуги никогда не предлагаются',
      'Мгновенная передача человеку при запросе нестандартных условий',
    ],
    bookingTitle: 'Управление бронями и депозитами без накладок',
    bookingPoints: [
      {
        title: 'Защита от пересечения интервалов и буферы',
        desc: 'Исключает пересекающиеся часы аренды и учитывает время на подготовку между рейсами.',
      },
      {
        title: 'Instant Booking или Request-to-Book',
        desc: 'Автоматическая фиксация для собственного флота или режим подтверждения оператором для партнёрского.',
      },
      {
        title: 'Разделение финансовых потоков',
        desc: 'Депозиты клиентов идут напрямую оператору; оплата SaaS-тарифа и минут идёт отдельно.',
      },
    ],
    whiteLabelTitle: '100% White-Label под вашим брендом и доменом',
    whiteLabelSub: 'Работает как отдельный сайт или подключается в 1 строку к вашему WordPress, Wix, Shopify или Tilda.',
    whiteLabelPoints: [
      'Универсальный виджет <script src=".../widget.js"> для готовых сайтов',
      'Изолированный инстанс (Vercel или локальный Docker)',
      'Свой домен, логотип, WhatsApp и юридические страницы',
    ],
    langsTitle: 'Английский, Арабский (RTL) и Русский',
    langsSub: 'Полноценная поддержка арабского RTL-интерфейса и локальных валют стран Залива.',
    integrationsTitle: 'Платёжные и AI-интеграции',
    integrationsSub: 'Прозрачный статус подключённых и ожидающих настройки модулей.',
    pricingTitle: 'Понятные SaaS-тарифы и пакеты минут',
    pricingSub: 'Чёткое разделение разовой настройки, ежемесячной подписки и предоплаченных минут AI.',
    viewFullPricing: 'Смотреть все тарифы',
    faqTitle: 'Частые вопросы',
    faqs: [
      {
        q: 'Нужно ли менять наш текущий сайт?',
        a: 'Нет. Вы можете использовать отдельную витрину или подключить наш виджет одной строкой к существующему сайту.',
      },
      {
        q: 'Куда поступают депозиты клиентов?',
        a: 'Напрямую на ваш подключённый шлюз (Stripe, Ziina, платёжную ссылку или USDT-кошелёк).',
      },
      {
        q: 'Может ли AI придумать цену или скидку?',
        a: 'Нет. Цены, налоги и доступные опции берутся из серверной конфигурации, а нестандартные запросы передаются менеджеру.',
      },
      {
        q: 'Работает ли WhatsApp Cloud API сразу?',
        a: 'Интеграция и webhook готовы в коде и находятся в статусе «Ожидает настройки» до подключения вашего Meta Business аккаунта.',
      },
    ],
    finalTitle: 'Готовы протестировать на своём флоте?',
    finalSub: 'Откройте интерактивное демо или закажите бесплатную консультацию.',
    footerTagline: 'B2B AI-консьерж и инфраструктура прямого бронирования',
  },
  ar: {
    navDemos: 'العروض الحية',
    navPricing: 'الأسعار',
    navIntegrations: 'التكاملات',
    navPartners: 'الشركاء',
    navBookDemo: 'احجز استشارة',
    heroEyebrow: 'بنية المساعد الذكي والحجز المباشر لشركات الخدمات الفاخرة',
    heroTitle: 'حوّل استفسارات ما بعد ساعات العمل إلى حجوزات فاخرة',
    heroSub:
      'مساعد ذكي للأعمال الفاخرة يجيب عن استفسارات الضيوف بالإنجليزية والعربية والروسية، ويقدّم تسعيرات دقيقة ويساعد في تحصيل عربون الحجز تحت علامتك التجارية.',
    ctaPrimary: 'جرّب العرض التفاعلي',
    ctaSecondary: 'احجز استشارة مجانية',
    demosTitle: 'عروض تفاعلية حسب القطاع',
    demosSub: 'استكشف نماذج تجريبية بأسعار وتوفر وقواعد ذكاء اصطناعي توضيحية.',
    openDemo: 'افتح العرض التفاعلي',
    problemsTitle: 'مصمم لحل تحديات المبيعات اليومية',
    problems: [
      {
        title: 'فقدان العملاء خارج أوقات الدوام',
        desc: 'يتواصل الضيوف ليلاً ومن مناطق زمنية مختلفة؛ وبدون رد فوري بلغتهم ينتقلون لمشغّل آخر.',
      },
      {
        title: 'حساب الأسعار والضرائب يدوياً',
        desc: 'يقضي الفريق ساعات في حساب الباقات والخصومات وضريبة القيمة المضافة بدلاً من إغلاق الحجوزات.',
      },
      {
        title: 'تعارض المواعيد والحجوزات غير المؤكدة',
        desc: 'المحادثات العشوائية تؤدي إلى تداخل الأوقات وحجوزات غير مدفوعة تعطل الأسطول.',
      },
      {
        title: 'الاعتماد على عمولات الوسطاء',
        desc: 'الاعتماد على المنصات الوسيطة يقلل هامش الربح ويبعد العميل عن علامتك التجارية.',
      },
    ],
    howTitle: 'كيف يعمل النظام',
    howSteps: [
      {
        step: '01',
        title: 'أضف الأسطول والأسعار والقواعد',
        desc: 'أدخل اليخوت أو السيارات أو السائقين أو الفلل مع الأسعار والضرائب والخدمات المسموحة.',
      },
      {
        step: '02',
        title: 'الذكاء الاصطناعي يجيب ويسعّر 24/7',
        desc: 'يتحدث الضيوف صوتياً أو نصياً بالإنجليزية والعربية والروسية وفق قواعد الخادم المعتمدة.',
      },
      {
        step: '03',
        title: 'قفل الموعد بعربون 20%',
        desc: 'يُحجز الموعد مؤقتاً لمدة 15 دقيقة ويُؤكد فور التحقق من الدفع بالبطاقة أو Ziina أو USDT أو المشغّل.',
      },
    ],
    voiceChatTitle: 'مساعد صوتي مباشر ومحادثة ذكية بضوابط صارمة',
    voiceChatSub: 'إجابات دقيقة مرتبطة بقاعدة بياناتك مع تحويل سلس للمدير البشري عند الحاجة.',
    voicePoints: [
      'مكالمة صوتية مباشرة في المتصفح (WebRTC) بالعربية والإنجليزية والروسية',
      'حماية صارمة لرصيد الدقائق وإيقاف تلقائي عند الوصول إلى 0 دقيقة',
      'تسجيلات المكالمات والنصوص وتحليلات الأداء داخل لوحة الإدارة',
    ],
    chatPoints: [
      'حساب الأسعار والضرائب من الخادم بدون أي تخمين',
      'عدم اقتراح أي خدمة إضافية معطّلة',
      'تحويل فوري للموظف عند طلب خصم خاص أو استثناء',
    ],
    bookingTitle: 'إدارة الحجوزات والعربون بدون تداخل',
    bookingPoints: [
      {
        title: 'منع تداخل الأوقات مع هامش التجهيز',
        desc: 'يمنع الحجز المتداخل للساعات ويراعي فترة التنظيف والتجهيز بين الرحلات.',
      },
      {
        title: 'حجز فوري أو طلب حجز للموافقة',
        desc: 'اختر القفل التلقائي للأسطول المباشر أو طلب الحجز لموافقة المشغّل للأساطيل الخارجية.',
      },
      {
        title: 'فصل التدفقات المالية بالكامل',
        desc: 'عربون العميل يذهب مباشرة لحساب المشغّل، بينما رسوم المنصة تبقى في مسار مستقل.',
      },
    ],
    whiteLabelTitle: 'هوية تجارية كاملة باسمك ونطاقك',
    whiteLabelSub: 'يعمل كموقع مستقل أو يُربط بسطر واحد على موقعك الحالي.',
    whiteLabelPoints: [
      'كود تضمين بسطر واحد <script src=".../widget.js"> لأي موقع جاهز',
      'خيار خادم مستقل ومعزول (Vercel أو Docker)',
      'نطاق مخصص وشعار وصفحات قانونية متعددة اللغات',
    ],
    langsTitle: 'الإنجليزية والعربية (RTL) والروسية',
    langsSub: 'واجهة عربية كاملة من اليمين إلى اليسار مع عملات وضرائب دول الخليج.',
    integrationsTitle: 'تكاملات الدفع والذكاء الاصطناعي',
    integrationsSub: 'حالة واضحة لجميع التكاملات الجاهزة والتي بانتظار الاعتماد.',
    pricingTitle: 'باقات اشتراك واضحة + باقات دقائق اختيارية',
    pricingSub: 'فصل تام بين رسوم التأسيس والاشتراك الشهري ودقائق الصوت مسبقة الدفع.',
    viewFullPricing: 'عرض الأسعار الكاملة',
    faqTitle: 'الأسئلة الشائعة',
    faqs: [
      {
        q: 'هل يستبدل النظام موقعنا الحالي؟',
        a: 'لا، يمكنك استخدام واجهة مستقلة أو إضافة سطر الودجت لموقعك الحالي.',
      },
      {
        q: 'أين تذهب مبالغ عربون العملاء؟',
        a: 'تصل مباشرة إلى بوابة الدفع الخاصة بك (Stripe أو Ziina أو رابط الدفع أو محفظة USDT).',
      },
      {
        q: 'هل يمكن للذكاء الاصطناعي اختلاق أسعار؟',
        a: 'لا، جميع الأسعار والضرائب محسوبة على الخادم، وطلبات الاستثناء تُحوّل للمدير.',
      },
      {
        q: 'هل WhatsApp Cloud API مفعّل الآن؟',
        a: 'البنية البرمجية جاهزة ومعلّمة بـ «بانتظار الإعداد» حتى اعتماد حساب Meta Business.',
      },
    ],
    finalTitle: 'هل ترغب بتجربة النظام على أسطولك؟',
    finalSub: 'جرّب العرض التفاعلي أو اطلب استشارة مجانية مخصصة لسوقك.',
    footerTagline: 'بنية المساعد الذكي والحجز المباشر للأعمال الفاخرة',
  },
}
