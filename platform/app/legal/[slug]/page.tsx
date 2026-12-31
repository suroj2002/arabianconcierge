import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import type { Lang } from '@/lib/i18n-ui'

export const dynamic = 'force-dynamic'

type LegalSlug = 'privacy' | 'terms' | 'refund'

interface LegalSection {
  heading: string
  body: string
}

interface LegalDoc {
  title: string
  updated: string
  sections: LegalSection[]
}

const LEGAL_DOCS: Record<LegalSlug, Record<Lang, LegalDoc>> = {
  privacy: {
    en: {
      title: 'Privacy Policy & AI Voice Disclosure',
      updated: 'Effective & Updated: December 2026',
      sections: [
        {
          heading: '1. Scope & Data Controller',
          body: 'This Privacy Policy governs how reservation details, contact information, payment references, and AI concierge interactions are collected and processed in compliance with UAE Federal Decree-Law No. 45 of 2021 (PDPL), KSA PDPL, and applicable international data protection laws.',
        },
        {
          heading: '2. Information We Collect',
          body: 'When you request a reservation, callback, or concierge quote, we process your name, international phone/WhatsApp number, optional email address, preferred booking schedule, optional identity/driving license verification file name (for vehicle/yacht compliance), and payment transaction identifiers.',
        },
        {
          heading: '3. AI Concierge & Call Recording Consent',
          body: 'Live Voice AI sessions and 15-second callback calls are assisted by automated AI voice technology and may be recorded and transcribed strictly for reservation accuracy, quality assurance, and dispute resolution. By initiating a voice call or callback request, you explicitly consent to audio recording and automated transcript processing.',
        },
        {
          heading: '4. Payment Processing & Security',
          body: 'Card payments are processed directly by PCI-DSS Level 1 certified gateways (such as Stripe or Ziina). We never store raw credit/debit card numbers or CVV codes on our servers. Blockchain transfers (USDT TRC20/BEP20) verify public transaction hashes only.',
        },
        {
          heading: '5. Data Isolation, Retention & Your Rights',
          body: 'Your booking records are isolated to the operating concierge desk fulfilling your reservation and are never sold to third parties. Audio recordings and transcripts are retained only as configured for booking verification and quality control. You may request access, correction, or deletion of your personal data at any time by contacting the operator desk listed in the site footer.',
        },
        {
          heading: '6. Third-Party Services & Interactive Demo Notice',
          body: 'Depending on operator configuration, this platform integrates with third-party providers including Stripe, Ziina, Paddle, TRON public network explorers, Vapi, ElevenLabs, Google Gemini, Telegram, and Meta WhatsApp Cloud API. Interactive demo pages display sample fleet, pricing, and availability only and do not process real transactions.',
        },
      ],
    },
    ru: {
      title: 'Политика конфиденциальности и записи AI-звонков',
      updated: 'Дата вступления в силу: Декабрь 2026',
      sections: [
        {
          heading: '1. Общие положения',
          body: 'Настоящая Политика регулирует обработку персональных данных клиентов при бронировании яхт, автомобилей, вилл и VIP-трансфера в соответствии с законодательством ОАЭ (PDPL), стран Залива и международными стандартами защиты данных.',
        },
        {
          heading: '2. Какие данные собираются',
          body: 'Мы обрабатываем имя, номер телефона / WhatsApp, выбранные дату и пакет аренды, примечания к заказу и идентификаторы транзакций оплаты для закрепления слота.',
        },
        {
          heading: '3. Голосовой AI и согласие на запись звонков',
          body: 'Голосовые сессии на сайте и обратные телефонные звонки обслуживаются голосовым искусственным интеллектом и могут записываться и расшифровываться исключительно для точности бронирования и контроля качества. Начиная голосовой звонок или запрашивая обратный вызов, вы даёте согласие на запись разговора.',
        },
        {
          heading: '4. Безопасность платежей',
          body: 'Оплата банковскими картами проходит через сертифицированные шлюзы PCI-DSS Level 1 (Stripe / Ziina). Данные банковских карт и CVV-коды не хранятся на наших серверах.',
        },
        {
          heading: '5. Хранение и удаление данных',
          body: 'Данные бронирования доступны только оператору, выполняющему ваш заказ, и не передаются рекламным сетям. Вы можете запросить удаление своих данных через контакты оператора в нижней части сайта.',
        },
      ],
    },
    ar: {
      title: 'سياسة الخصوصية والإفصاح عن تسجيل مكالمات الذكاء الاصطناعي',
      updated: 'تاريخ السريان والتحديث: ديسمبر 2026',
      sections: [
        {
          heading: '1. النطاق وحماية البيانات',
          body: 'توضّح هذه السياسة كيفية جمع ومعالجة بيانات الحجز والتواصل بما يتوافق مع قانون حماية البيانات الشخصية الإماراتي (PDPL) وأنظمة دول مجلس التعاون الخليجي والمعايير الدولية.',
        },
        {
          heading: '2. البيانات التي نجمعها',
          body: 'عند طلب حجز أو مكالمة، نعالج الاسم ورقم الهاتف/واتساب وتاريخ ووقت الحجز المفضل ومعرّفات عمليات الدفع لتثبيت الموعد.',
        },
        {
          heading: '3. المساعد الصوتي الذكي والموافقة على تسجيل المكالمات',
          body: 'تُدار المكالمات الصوتية المباشرة وطلبات معاودة الاتصال عبر تقنية الذكاء الاصطناعي الصوتي، وقد يتم تسجيلها وتفريغها نصياً لضمان دقة الحجز وجودة الخدمة. ببدء المكالمة أو طلب الاتصال، فإنك توافق صراحةً على تسجيل المكالمة.',
        },
        {
          heading: '4. أمن المدفوعات',
          body: 'تتم معالجة البطاقات البنكية عبر بوابات دفع معتمدة بمعيار PCI-DSS من المستوى الأول (مثل Stripe وZiina)، ولا نقوم بتخزين أرقام البطاقات أو رموز الأمان على خوادمنا.',
        },
        {
          heading: '5. حقوقك وعزل البيانات',
          body: 'تُحفظ بيانات الحجز لدى المشغّل المباشر المسؤول عن خدمتك فقط ولا تُباع لأي طرف ثالث. يمكنك طلب تعديل أو حذف بياناتك عبر التواصل مع المشغّل الموضح أسفل الموقع.',
        },
      ],
    },
  },
  terms: {
    en: {
      title: 'Terms of Service & VIP Slot Reservation Agreement',
      updated: 'Effective & Updated: December 2026',
      sections: [
        {
          heading: '1. Reservation & 20% Deposit Slot Lock',
          body: 'Submitting a booking request places a temporary 15-minute checkout hold on the selected fleet unit, color/edition, and date. A reservation becomes binding only once the 20% reservation deposit (or full amount) is verified via hosted card checkout, official payment link, or on-chain transfer.',
        },
        {
          heading: '2. Balance Payment & Operator Requirements',
          body: 'The remaining 80% balance is settled directly with the fleet operator prior to boarding, handover, or check-in, subject to standard maritime, aviation, traffic, or hospitality identification requirements (valid passport, Emirates ID, or driving license where applicable).',
        },
        {
          heading: '3. Pricing & Taxes',
          body: 'Displayed package rates reflect the selected duration multiplier and applicable local VAT (e.g., 5% UAE/Oman, 15% KSA, 0% Qatar). Optional verified add-ons selected during booking are itemized in your confirmation summary.',
        },
        {
          heading: '4. Safety, Weather & Broker vs. Platform Responsibility',
          body: 'Coast Guard weather warnings, mechanical safety inspections, or government protocol restrictions may require rescheduling. Arabian Concierge provides software and AI concierge infrastructure; actual fleet delivery, local licensing, and customer service fulfillment remain the responsibility of the operating broker. Interactive demos do not represent live binding inventory.',
        },
      ],
    },
    ru: {
      title: 'Условия обслуживания и правила бронирования слотов',
      updated: 'Дата вступления в силу: Декабрь 2026',
      sections: [
        {
          heading: '1. Фиксация слота и депозит 20%',
          body: 'При оформлении заявки выбранная единица флота, цвет и дата удерживаются на 15 минут для завершения оплаты. Бронь считается полностью подтверждённой только после поступления депозита 20% через платёжный шлюз, официальную ссылку оператора или подтверждённый перевод.',
        },
        {
          heading: '2. Оплата остатка и документы',
          body: 'Оставшиеся 80% оплачиваются непосредственно оператору перед подачей, посадкой или заселением. Для аренды авто, яхт и вилл требуется действующий паспорт и (для аренды авто без водителя) водительское удостоверение.',
        },
        {
          heading: '3. Цены и налоги',
          body: 'Все цены рассчитываются прозрачно с учётом выбранного пакета часов/суток и местного НДС (5% ОАЭ/Оман, 15% КСА, 0% Катар).',
        },
        {
          heading: '4. Погодные условия и безопасность',
          body: 'При штормовом предупреждении береговой охраны или технических регламентах безопасности клиенту предоставляется бесплатный перенос даты, равнозначная/улучшенная замена или полный возврат депозита.',
        },
      ],
    },
    ar: {
      title: 'شروط الخدمة واتفاقية تثبيت الحجز',
      updated: 'تاريخ السريان والتحديث: ديسمبر 2026',
      sections: [
        {
          heading: '1. تثبيت الموعد وعربون 20%',
          body: 'يؤدي إرسال طلب الحجز إلى حجز الموعد واللون المحدد مؤقتاً لمدة 15 دقيقة لإتمام الدفع. يصبح الحجز مؤكداً فقط بعد التحقق من سداد عربون 20% عبر بوابة الدفع أو رابط المشغّل الرسمي.',
        },
        {
          heading: '2. سداد المتبقي ومتطلبات الهوية',
          body: 'يُسدد المبلغ المتبقي (80%) مباشرة للمشغّل قبل الاستلام أو الصعود أو تسجيل الدخول، مع إبراز إثبات الهوية الساري أو رخصة القيادة حسب نوع الخدمة.',
        },
        {
          heading: '3. الأسعار والضرائب',
          body: 'تُحتسب الأسعار بشفافية وفق الباقة المختارة وضريبة القيمة المضافة المحلية المعمول بها في الدولة.',
        },
        {
          heading: '4. السلامة والأحوال الجوية',
          body: 'في حال تحذيرات خفر السواحل أو الظروف القاهرة التي تمنع تقديم الخدمة بأمان، يحق للعميل إعادة جدولة الموعد مجاناً أو الحصول على بديل مماثل أو استرداد العربون بالكامل.',
        },
      ],
    },
  },
  refund: {
    en: {
      title: 'Cancellation & Deposit Refund Policy',
      updated: 'Effective & Updated: December 2026',
      sections: [
        {
          heading: '1. Free Cancellation Window (24+ Hours Prior)',
          body: 'Cancellations requested at least 24 hours prior to the scheduled start date and time qualify for a 100% refund of the 20% reservation deposit, or complimentary rescheduling to another open date.',
        },
        {
          heading: '2. Late Cancellation & No-Show (< 24 Hours)',
          body: 'Because fleet units, captains, and chauffeurs are taken off the market once your slot is locked, cancellations made less than 24 hours before departure/handover or guest no-shows may forfeit the 20% reservation deposit unless waived by the operator.',
        },
        {
          heading: '3. Operator Cancellation or Coast Guard Weather Hold',
          body: 'If the operator cancels due to Coast Guard weather restrictions or technical unavailability and no mutually agreed reschedule date is selected, 100% of the paid deposit is refunded.',
        },
        {
          heading: '4. Refund Method & Settlement Timeline',
          body: 'Approved card refunds (Visa / Mastercard / Apple Pay via Stripe or Ziina) are issued directly back to the original payment card within 3–7 business days depending on the issuing bank. Direct bank-link or USDT transfers are refunded by the operator to the originating account/wallet.',
        },
      ],
    },
    ru: {
      title: 'Политика отмены бронирования и возврата средств',
      updated: 'Дата вступления в силу: Декабрь 2026',
      sections: [
        {
          heading: '1. Бесплатная отмена за 24 часа и более',
          body: 'При отмене бронирования не позднее чем за 24 часа до начала аренды депозит 20% возвращается в полном объёме (100%) либо бесплатно переносится на другую свободную дату.',
        },
        {
          heading: '2. Поздняя отмена (менее 24 часов) и неявка',
          body: 'Поскольку выбранная яхта, автомобиль или вилла снимаются с продажи и закрепляются за вами, при отмене менее чем за 24 часа до подачи или неявке депозит 20% может удерживаться оператором в счёт простоя.',
        },
        {
          heading: '3. Отмена по погоде или со стороны оператора',
          body: 'В случае запрета выхода в море береговой охраной или технической невозможности подачи со стороны оператора депозит возвращается на 100% либо переносится по желанию клиента.',
        },
        {
          heading: '4. Сроки и способ возврата',
          body: 'Возвраты по банковским картам (Stripe / Ziina) оформляются обратно на карту оплаты и зачисляются банком-эмитентом в течение 3–7 рабочих дней.',
        },
      ],
    },
    ar: {
      title: 'سياسة الإلغاء واسترداد العربون',
      updated: 'تاريخ السريان والتحديث: ديسمبر 2026',
      sections: [
        {
          heading: '1. الإلغاء المجاني قبل 24 ساعة أو أكثر',
          body: 'تؤهل طلبات الإلغاء المقدمة قبل 24 ساعة على الأقل من موعد الحجز لاسترداد كامل (100%) لعربون الحجز البالغ 20%، أو تغيير الموعد مجاناً.',
        },
        {
          heading: '2. الإلغاء المتأخر (أقل من 24 ساعة) أو عدم الحضور',
          body: 'نظراً لإيقاف عرض اليخت أو السيارة أو الفيلا وتخصيص الطاقم فور قفل الموعد، قد يُحتفظ بعربون 20% في حال الإلغاء قبل أقل من 24 ساعة من الموعد أو عدم الحضور.',
        },
        {
          heading: '3. الإلغاء بسبب الطقس أو من طرف المشغّل',
          body: 'إذا تعذر تنفيذ الحجز بسبب تحذيرات الطقس الرسمية أو عطل فني من جانب المشغّل دون اختيار موعد بديل، يُعاد العربون المدفوع بنسبة 100%.',
        },
        {
          heading: '4. آلية ومدة الاسترداد',
          body: 'تُعاد مبالغ البطاقات البنكية مباشرة إلى نفس بطاقة الدفع الأصلية خلال 3 إلى 7 أيام عمل حسب البنك المصدر للبطاقة.',
        },
      ],
    },
  },
}

const NAV_LABELS: Record<Lang, { back: string; privacy: string; terms: string; refund: string }> = {
  en: {
    back: '← Return to Fleet',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    refund: 'Refund Policy',
  },
  ru: {
    back: '← Вернуться к каталогу',
    privacy: 'Конфиденциальность',
    terms: 'Условия',
    refund: 'Возврат средств',
  },
  ar: {
    back: '→ العودة إلى الأسطول',
    privacy: 'سياسة الخصوصية',
    terms: 'شروط الخدمة',
    refund: 'سياسة الاسترداد',
  },
}

export default async function LegalPage({
  params,
  searchParams = {},
}: {
  params: { slug: string }
  searchParams?: { lang?: string; brand?: string }
}) {
  const slug = params.slug as LegalSlug
  if (!['privacy', 'terms', 'refund'].includes(slug)) {
    notFound()
  }

  const cookieLang = cookies().get('lang')?.value
  const rawLang = searchParams.lang || cookieLang
  const lang: Lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
  const runtimeCfg = await getRuntimeSettings()
  const brandName =
    (searchParams.brand && searchParams.brand.trim()) ||
    runtimeCfg.brand_name ||
    'Arabian Concierge'

  const doc = LEGAL_DOCS[slug][lang]
  const nav = NAV_LABELS[lang]
  const qs = new URLSearchParams({ lang })
  if (searchParams.brand) qs.set('brand', searchParams.brand)
  const suffix = `?${qs.toString()}`

  return (
    <main
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="mx-auto max-w-3xl px-4 py-10 pb-20 sm:px-6"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${suffix}`}
          className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-bold transition hover:border-[var(--ring)]"
        >
          {nav.back}
        </Link>
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          {(['privacy', 'terms', 'refund'] as LegalSlug[]).map((key) => (
            <Link
              key={key}
              href={`/legal/${key}${suffix}`}
              className={
                'rounded-full px-3.5 py-1.5 transition ' +
                (key === slug
                  ? 'btn-gold-luxury'
                  : 'border border-[var(--border)] bg-[var(--card)] opacity-75 hover:opacity-100')
              }
            >
              {nav[key]}
            </Link>
          ))}
        </div>
      </div>

      <article className="luxury-card space-y-6 p-6 sm:p-8">
        <header className="border-b border-[var(--border)] pb-5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ring)]">
            <ShieldCheck size={14} />
            <span>{brandName}</span>
          </p>
          <h1 className="font-serif-display mt-1.5 text-3xl font-semibold sm:text-4xl">
            {doc.title}
          </h1>
          <p className="mt-2 text-xs opacity-65">{doc.updated}</p>
        </header>

        <div className="space-y-5 text-sm leading-relaxed">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-1.5">
              <h2 className="text-base font-bold text-[var(--foreground)]">{sec.heading}</h2>
              <p className="text-xs leading-relaxed opacity-85 sm:text-sm">{sec.body}</p>
            </section>
          ))}
        </div>
      </article>
    </main>
  )
}
