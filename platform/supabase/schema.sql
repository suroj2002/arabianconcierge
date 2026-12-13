-- ============================================================
-- GCC Luxury Concierge Platform (V4) — Supabase PostgreSQL Schema
-- Run in Supabase Dashboard → SQL Editor → New Query
-- ============================================================

create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============================================================
-- ENUMS
-- ============================================================
do $$ begin
  create type item_status as enum ('available', 'booked', 'maintenance', 'inactive');
exception when duplicate_object then null; end $$;

do $$ begin
  create type booking_status as enum (
    'pending',
    'awaiting_verification',
    'deposit_paid',
    'full_paid',
    'cancelled',
    'refunded',
    'failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_type as enum ('deposit', 'full');
exception when duplicate_object then null; end $$;

do $$ begin
  create type block_reason as enum ('booked', 'hold', 'maintenance', 'owner_use', 'blocked');
exception when duplicate_object then null; end $$;

-- ============================================================
-- OPERATORS (Tenants)
-- ============================================================
create table if not exists operators (
  id uuid primary key default gen_random_uuid(),
  brand_name text not null,
  brand_slug text not null unique,
  whatsapp text not null,
  telegram_chat_id text,
  market text not null,                       -- 'dubai' | 'riyadh' | 'jeddah' | 'doha' | 'muscat'
  niche text not null,                        -- 'yacht' | 'chauffeur' | 'rental' | 'stays'
  default_lang text default 'en',             -- 'en' | 'ru' | 'ar'
  theme text default 'light',                 -- 'light' | 'dark'
  payment_mode text default 'sandbox',        -- 'stripe' | 'ziina' | 'payment_link' | 'sandbox'
  payment_link_url text,                      -- Operator's own Ziina / Tap / Moyasar / Network link (Mode B)
  usdt_trc20_wallet text,                     -- Optional operator USDT TRC20 address
  stripe_account_id text,
  stripe_onboarding_complete boolean default false,
  commission_rate numeric(4,3) default 0.10,
  is_active boolean default true,
  settings jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_operators_brand_slug on operators(brand_slug);
create index if not exists idx_operators_market_niche on operators(market, niche);

-- ============================================================
-- MARKETS (Reference data)
-- ============================================================
create table if not exists markets (
  id text primary key,
  name jsonb not null,
  country jsonb not null,
  currency text not null,
  currency_symbol text not null,
  usd_rate numeric(10,4) not null,
  vat_rate numeric(4,3) default 0,
  airport text,
  default_lang text default 'en',
  phone_placeholder text,
  marina jsonb,
  areas jsonb,
  payment_methods jsonb,
  pay_badges text[],
  created_at timestamptz default now()
);

-- ============================================================
-- NICHES (Reference data)
-- ============================================================
create table if not exists niches (
  id text primary key,
  name jsonb not null,
  theme_class text not null,
  sound_mode text not null,
  unit_label jsonb not null,
  badge jsonb not null,
  hero_title jsonb not null,
  hero_sub jsonb not null,
  durations jsonb not null,
  extra_field jsonb not null,
  categories jsonb not null,
  services jsonb not null,
  created_at timestamptz default now()
);

-- ============================================================
-- ITEMS (Yachts / Cars / Chauffeur Fleet / Villas)
-- ============================================================
create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  external_id text,
  name text not null,
  category text not null,
  tag jsonb not null,
  specs jsonb not null,
  amenities jsonb not null default '{"en":[],"ru":[],"ar":[]}'::jsonb,
  images jsonb not null default '{}'::jsonb,
  model_3d_url text,
  sketchfab_id text,
  base_price_cents integer not null,          -- Minor units (fils/halala = *100, baisa OMR = *1000)
  currency text not null,
  vat_rate numeric(4,3) default 0,
  status item_status default 'available',
  units_total integer default 1,
  units_available integer default 1,
  sort_order integer default 0,
  notes jsonb,
  return_date date,
  return_time time,
  next_free_time time,
  is_featured boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_items_operator on items(operator_id);
create index if not exists idx_items_operator_status on items(operator_id, status);
create index if not exists idx_items_category on items(category);

-- ============================================================
-- BOOKINGS (Defined BEFORE availability_blocks!)
-- ============================================================
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  item_id uuid not null references items(id) on delete restrict,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  extra_info text,
  start_date date not null,
  end_date date not null,
  start_time time not null,
  duration_value text not null,
  duration_multiplier numeric(4,2) not null,
  base_price_cents integer not null,
  vat_cents integer not null,
  total_cents integer not null,
  deposit_cents integer not null,
  currency text not null,
  payment_status booking_status default 'pending',
  payment_type payment_type default 'deposit',
  payment_method text default 'stripe',       -- 'stripe' | 'ziina' | 'payment_link' | 'sandbox'
  stripe_session_id text unique,
  stripe_payment_intent_id text,
  stripe_checkout_url text,
  verification_token text,                    -- HMAC/secret token for 1-click Telegram confirmation
  hold_expires_at timestamptz,                -- 15-min auto-expiring hold for static payment link mode
  confirmed_by_operator boolean default false,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  refunded_at timestamptz,
  refund_reason text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_bookings_operator on bookings(operator_id);
create index if not exists idx_bookings_operator_status on bookings(operator_id, payment_status);
create index if not exists idx_bookings_item_date on bookings(item_id, start_date);
create index if not exists idx_bookings_stripe_session on bookings(stripe_session_id);
create index if not exists idx_bookings_customer_phone on bookings(customer_phone);

-- ============================================================
-- AVAILABILITY BLOCKS (Calendar blocking & 15-min expiring holds)
-- ============================================================
create table if not exists availability_blocks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  unit_index integer default 0,
  start_date date not null,
  end_date date not null,
  start_time time,
  end_time time,
  reason block_reason default 'booked',
  expires_at timestamptz,                     -- Used when reason = 'hold' (auto-releases when expired!)
  booking_id uuid references bookings(id) on delete cascade,
  notes text,
  created_at timestamptz default now()
);

create index if not exists idx_availability_item_date on availability_blocks(item_id, start_date, end_date);
create index if not exists idx_availability_booking on availability_blocks(booking_id);

-- ============================================================
-- AUDIT LOGS & AI CHAT LOGS
-- ============================================================
create table if not exists audit_logs (
  id bigserial primary key,
  operator_id uuid references operators(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  item_id uuid references items(id) on delete set null,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz default now()
);

create index if not exists idx_audit_operator on audit_logs(operator_id);
create index if not exists idx_audit_booking on audit_logs(booking_id);
create index if not exists idx_audit_created on audit_logs(created_at desc);

create table if not exists ai_chat_logs (
  id bigserial primary key,
  operator_id uuid references operators(id) on delete set null,
  session_id text not null,
  user_ip text,
  lang text not null,
  message text not null,
  reply text not null,
  model text,
  tokens_used integer,
  latency_ms integer,
  created_at timestamptz default now()
);

create index if not exists idx_ai_chat_operator on ai_chat_logs(operator_id);
create index if not exists idx_ai_chat_session on ai_chat_logs(session_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
alter table operators enable row level security;
drop policy if exists "public_read_active_operators" on operators;
create policy "public_read_active_operators" on operators for select using (is_active = true or auth.uid() = id);
drop policy if exists "operator_own_modify" on operators;
create policy "operator_own_modify" on operators for all using (auth.uid() = id) with check (auth.uid() = id);

alter table items enable row level security;
drop policy if exists "public_read_visible_items" on items;
create policy "public_read_visible_items" on items for select using (status != 'inactive' or operator_id = auth.uid());
drop policy if exists "operator_items_modify" on items;
create policy "operator_items_modify" on items for all using (operator_id = auth.uid()) with check (operator_id = auth.uid());

alter table availability_blocks enable row level security;
drop policy if exists "public_read_availability" on availability_blocks;
create policy "public_read_availability" on availability_blocks for select using (true);
drop policy if exists "operator_availability_modify" on availability_blocks;
create policy "operator_availability_modify" on availability_blocks for all using (
  item_id in (select id from items where operator_id = auth.uid())
);

alter table bookings enable row level security;
drop policy if exists "operator_bookings" on bookings;
create policy "operator_bookings" on bookings for all using (operator_id = auth.uid());

alter table audit_logs enable row level security;
drop policy if exists "operator_audit_read" on audit_logs;
create policy "operator_audit_read" on audit_logs for select using (operator_id = auth.uid());
drop policy if exists "operator_audit_insert" on audit_logs;
create policy "operator_audit_insert" on audit_logs for insert with check (operator_id = auth.uid());

alter table ai_chat_logs enable row level security;
drop policy if exists "operator_ai_chat" on ai_chat_logs;
create policy "operator_ai_chat" on ai_chat_logs for select using (operator_id = auth.uid());

alter table markets enable row level security;
drop policy if exists "public_read_markets" on markets;
create policy "public_read_markets" on markets for select using (true);

alter table niches enable row level security;
drop policy if exists "public_read_niches" on niches;
create policy "public_read_niches" on niches for select using (true);

-- ============================================================
-- HELPER RPC FUNCTIONS
-- ============================================================

-- Atomic booking payment confirmation (Stripe/Ziina webhook OR Operator 1-click Telegram confirm)
create or replace function confirm_booking_payment(
  p_booking_id uuid,
  p_payment_intent_id text,
  p_amount_cents integer,
  p_payment_type payment_type default 'deposit'
) returns void language plpgsql security definer as $$
declare
  v_booking bookings%rowtype;
  v_item items%rowtype;
begin
  select * into v_booking from bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found: %', p_booking_id;
  end if;

  if v_booking.payment_status in ('deposit_paid', 'full_paid') then
    return;
  end if;

  select * into v_item from items where id = v_booking.item_id for update;

  update bookings set
    payment_status = case when p_payment_type = 'full' then 'full_paid' else 'deposit_paid' end,
    stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id),
    hold_expires_at = null,
    confirmed_at = now(),
    updated_at = now()
  where id = p_booking_id;

  -- Upgrade any temporary 15-min hold to permanent 'booked' block, or insert new block
  delete from availability_blocks where booking_id = p_booking_id;
  insert into availability_blocks (item_id, unit_index, start_date, end_date, start_time, end_time, reason, expires_at, booking_id)
  values (
    v_booking.item_id,
    0,
    v_booking.start_date,
    v_booking.end_date,
    v_booking.start_time,
    (v_booking.start_time + interval '2 hours'),
    'booked',
    null,
    v_booking.id
  );

  update items set
    units_available = greatest(0, units_available - 1),
    status = case when units_available - 1 <= 0 then 'booked' else status end,
    updated_at = now()
  where id = v_booking.item_id;

  insert into audit_logs (operator_id, booking_id, item_id, action, new_data)
  values (
    v_booking.operator_id,
    p_booking_id,
    v_booking.item_id,
    'payment_confirmed',
    jsonb_build_object(
      'amount_cents', p_amount_cents,
      'payment_type', p_payment_type,
      'payment_intent_id', p_payment_intent_id
    )
  );
end;
$$;

-- Cancel booking and release availability
create or replace function cancel_booking(
  p_booking_id uuid,
  p_reason text,
  p_operator_id uuid
) returns void language plpgsql security definer as $$
declare
  v_booking bookings%rowtype;
  v_was_confirmed boolean;
begin
  select * into v_booking from bookings where id = p_booking_id and operator_id = p_operator_id for update;
  if not found then
    raise exception 'Booking not found or access denied';
  end if;

  if v_booking.payment_status in ('cancelled', 'refunded') then
    return;
  end if;

  v_was_confirmed := v_booking.payment_status in ('deposit_paid', 'full_paid');

  delete from availability_blocks where booking_id = p_booking_id;

  update bookings set
    payment_status = 'cancelled',
    hold_expires_at = null,
    cancelled_at = now(),
    cancel_reason = p_reason,
    updated_at = now()
  where id = p_booking_id;

  if v_was_confirmed then
    update items set
      units_available = least(units_total, units_available + 1),
      status = case when units_available + 1 > 0 then 'available' else status end,
      updated_at = now()
    where id = v_booking.item_id;
  end if;

  insert into audit_logs (operator_id, booking_id, item_id, action, new_data)
  values (p_operator_id, p_booking_id, v_booking.item_id, 'booking_cancelled', jsonb_build_object('reason', p_reason));
end;
$$;

-- Check availability (ignores expired 15-min holds automatically!)
create or replace function check_availability(
  p_item_id uuid,
  p_start_date date,
  p_end_date date,
  p_unit_index integer default 0
) returns boolean language sql stable as $$
  select not exists (
    select 1 from availability_blocks
    where item_id = p_item_id
      and unit_index = p_unit_index
      and start_date <= p_end_date
      and end_date >= p_start_date
      and (
        reason in ('booked', 'maintenance', 'owner_use')
        or (reason = 'hold' and (expires_at is null or expires_at > now()))
      )
  );
$$;

-- Get available units count for item on date
create or replace function get_available_units(
  p_item_id uuid,
  p_date date
) returns integer language sql stable as $$
  select coalesce((
    select greatest(0, i.units_total - count(distinct b.unit_index)::integer)
    from items i
    left join availability_blocks b
      on b.item_id = i.id
      and b.unit_index < i.units_total
      and b.start_date <= p_date
      and b.end_date >= p_date
      and (
        b.reason in ('booked', 'maintenance', 'owner_use')
        and true
        or (b.reason = 'hold' and (b.expires_at is null or b.expires_at > now()))
      )
    where i.id = p_item_id
    group by i.units_total
  ), 0);
$$;

create or replace function decrement_available_units(p_item_id uuid) returns void language plpgsql as $$
begin
  update items set
    units_available = greatest(0, units_available - 1),
    status = case when units_available - 1 <= 0 then 'booked' else status end,
    updated_at = now()
  where id = p_item_id;
end;
$$;

create or replace function increment_available_units(p_item_id uuid) returns void language plpgsql as $$
begin
  update items set
    units_available = least(units_total, units_available + 1),
    status = case when units_available + 1 > 0 then 'available' else status end,
    updated_at = now()
  where id = p_item_id;
end;
$$;

-- Fixed trailing comma bug in json_build_object
create or replace function get_operator_stats(p_operator_id uuid) returns json language plpgsql stable as $$
declare
  v_stats json;
begin
  select json_build_object(
    'total_items', (select count(*) from items where operator_id = p_operator_id and status != 'inactive'),
    'available_items', (select count(*) from items where operator_id = p_operator_id and status = 'available'),
    'booked_items', (select count(*) from items where operator_id = p_operator_id and status = 'booked'),
    'total_bookings', (select count(*) from bookings where operator_id = p_operator_id),
    'pending_bookings', (select count(*) from bookings where operator_id = p_operator_id and payment_status in ('pending', 'awaiting_verification')),
    'confirmed_bookings', (select count(*) from bookings where operator_id = p_operator_id and payment_status in ('deposit_paid', 'full_paid')),
    'total_revenue_cents', (select coalesce(sum(total_cents), 0) from bookings where operator_id = p_operator_id and payment_status in ('deposit_paid', 'full_paid')),
    'monthly_bookings', (select count(*) from bookings where operator_id = p_operator_id and created_at >= now() - interval '30 days')
  ) into v_stats;
  return v_stats;
end;
$$;

-- ============================================================
-- TRIGGERS
-- ============================================================
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists operators_updated_at on operators;
create trigger operators_updated_at before update on operators for each row execute function update_updated_at();

drop trigger if exists items_updated_at on items;
create trigger items_updated_at before update on items for each row execute function update_updated_at();

drop trigger if exists bookings_updated_at on bookings;
create trigger bookings_updated_at before update on bookings for each row execute function update_updated_at();

-- ============================================================
-- SEED DATA: 5 GCC Markets & 4 Luxury Niches (100% Pure Scripts)
-- ============================================================
insert into markets (id, name, country, currency, currency_symbol, usd_rate, vat_rate, airport, default_lang, phone_placeholder, marina, areas, payment_methods, pay_badges) values
('dubai',
 '{"en": "Dubai", "ru": "Дубай", "ar": "دبي"}',
 '{"en": "UAE", "ru": "ОАЭ", "ar": "الإمارات"}',
 'AED', 'AED', 3.67, 0.05, 'DXB / DWC', 'en', '+971 50 123 4567',
 '{"en": "Dubai Marina & Palm Jumeirah", "ru": "Дубай Марина и Палм-Джумейра", "ar": "دبي مارينا ونخلة جميرا"}',
 '{"en": ["Dubai Marina", "Downtown / Burj Khalifa", "Palm Jumeirah", "DXB Airport", "DIFC", "Abu Dhabi"], "ru": ["Дубай Марина", "Даунтаун / Бурдж-Халифа", "Палм-Джумейра", "Аэропорт DXB", "DIFC", "Абу-Даби"], "ar": ["دبي مارينا", "وسط مدينة دبي", "نخلة جميرا", "مطار دبي DXB", "مركز دبي المالي DIFC", "أبوظبي"]}',
 '{"en": [{"value": "deposit", "label": "20% Instant Lock (Apple Pay / Ziina / Stripe)"}, {"value": "full", "label": "100% Online Card / Apple Pay"}, {"value": "whatsapp", "label": "Ask / Hold via WhatsApp"}], "ru": [{"value": "deposit", "label": "Депозит 20% онлайн (Apple Pay / Ziina / Stripe)"}, {"value": "full", "label": "100% оплата картой / Apple Pay"}, {"value": "whatsapp", "label": "Уточнить через WhatsApp"}], "ar": [{"value": "deposit", "label": "عربون فوري 20% (Apple Pay / بطاقة)"}, {"value": "full", "label": "دفع 100% أونلاين (بطاقة / Apple Pay)"}, {"value": "whatsapp", "label": "استفسار عبر واتساب"}]}',
 ARRAY['Apple Pay', 'Visa / Mastercard', 'Ziina', 'USDT']
),
('riyadh',
 '{"en": "Riyadh", "ru": "Эр-Рияд", "ar": "الرياض"}',
 '{"en": "Saudi Arabia", "ru": "Саудовская Аравия", "ar": "السعودية"}',
 'SAR', 'SAR', 3.75, 0.15, 'RUH (King Khalid)', 'ar', '+966 50 123 4567',
 '{"en": "Diriyah & KAFD Riyadh", "ru": "Дирия и KAFD Эр-Рияд", "ar": "الدرعية ومركز الملك عبدالله المالي"}',
 '{"en": ["KAFD Financial District", "Olaya & Kingdom Tower", "RUH Airport", "Diplomatic Quarter", "Diriyah"], "ru": ["KAFD (Деловой центр)", "Олайя и Kingdom Tower", "Аэропорт RUH", "Дипквартал", "Дирия"], "ar": ["كافد (KAFD)", "العليا وبرج المملكة", "مطار الملك خالد RUH", "الحي الدبلوماسي", "الدرعية"]}',
 '{"en": [{"value": "deposit", "label": "20% Instant Lock (Mada / Apple Pay)"}, {"value": "full", "label": "100% Online (Mada / Visa / Moyasar)"}, {"value": "whatsapp", "label": "Confirm via WhatsApp"}], "ru": [{"value": "deposit", "label": "Депозит 20% (Mada / Apple Pay)"}, {"value": "full", "label": "100% онлайн (Mada / Visa)"}, {"value": "whatsapp", "label": "Подтвердить через WhatsApp"}], "ar": [{"value": "deposit", "label": "عربون تثبيت 20% (مدى / Apple Pay)"}, {"value": "full", "label": "دفع 100% أونلاين (مدى / فيزا)"}, {"value": "whatsapp", "label": "تأكيد عبر واتساب"}]}',
 ARRAY['Mada مدى', 'Apple Pay', 'STC Pay', 'Visa / MC']
),
('jeddah',
 '{"en": "Jeddah & Makkah", "ru": "Джидда и Мекка", "ar": "جدة ومكة"}',
 '{"en": "Saudi Arabia", "ru": "Саудовская Аравия", "ar": "السعودية"}',
 'SAR', 'SAR', 3.75, 0.15, 'JED (King Abdulaziz)', 'ar', '+966 55 123 4567',
 '{"en": "Jeddah Yacht Club & Red Sea", "ru": "Яхт-клуб Джидды и Красное море", "ar": "نادي جدة لليخوت والبحر الأحمر"}',
 '{"en": ["JED Airport Terminal 1", "Makkah Clock Tower / Haram", "Madinah Al-Munawwarah", "Jeddah Yacht Club", "Obhur Red Sea"], "ru": ["Аэропорт Джидды JED", "Мекка (Аль-Харам)", "Медина", "Яхт-клуб Джидды", "Обхур (Красное море)"], "ar": ["مطار الملك عبدالعزيز JED", "مكة المكرمة (الحرم)", "المدينة المنورة", "نادي جدة لليخوت", "أبحر والبحر الأحمر"]}',
 '{"en": [{"value": "deposit", "label": "20% Instant Lock (Mada / Apple Pay)"}, {"value": "full", "label": "100% Online (Mada / Visa)"}, {"value": "whatsapp", "label": "Confirm Umrah / VIP Trip via WhatsApp"}], "ru": [{"value": "deposit", "label": "Депозит 20% (Mada / Apple Pay)"}, {"value": "full", "label": "100% онлайн картой"}, {"value": "whatsapp", "label": "Подтвердить VIP-трансфер в WhatsApp"}], "ar": [{"value": "deposit", "label": "عربون فوري 20% (مدى / Apple Pay)"}, {"value": "full", "label": "دفع 100% أونلاين (مدى / فيزا)"}, {"value": "whatsapp", "label": "تأكيد توصيل العمرة / VIP عبر واتساب"}]}',
 ARRAY['Mada مدى', 'Apple Pay', 'STC Pay', 'Visa / MC']
),
('doha',
 '{"en": "Doha", "ru": "Доха", "ar": "الدوحة"}',
 '{"en": "Qatar", "ru": "Катар", "ar": "قطر"}',
 'QAR', 'QAR', 3.64, 0, 'DOH (Hamad Intl)', 'en', '+974 5512 3456',
 '{"en": "The Pearl-Qatar & Lusail Marina", "ru": "Жемчужина Катара и Лусаил Марина", "ar": "اللؤلؤة ومارينا لوسيل"}',
 '{"en": ["Hamad Intl Airport (DOH)", "The Pearl-Qatar", "Lusail Marina", "West Bay", "Katara & Msheireb"], "ru": ["Аэропорт Хамад (DOH)", "The Pearl-Qatar", "Лусаил Марина", "Уэст-Бэй", "Катара и Мшейреб"], "ar": ["مطار حمد الدولي DOH", "اللؤلؤة قطر", "مارينا لوسيل", "الخليج الغربي", "كتارا ومشيرب"]}',
 '{"en": [{"value": "deposit", "label": "20% Instant Lock (Apple Pay / Card)"}, {"value": "full", "label": "100% Online (Visa / Mastercard)"}, {"value": "whatsapp", "label": "Confirm via WhatsApp"}], "ru": [{"value": "deposit", "label": "Депозит 20% онлайн (Apple Pay / Карта)"}, {"value": "full", "label": "100% оплата картой"}, {"value": "whatsapp", "label": "Подтвердить через WhatsApp"}], "ar": [{"value": "deposit", "label": "عربون تثبيت 20% (Apple Pay / بطاقة)"}, {"value": "full", "label": "دفع 100% أونلاين (فيزا / ماستركارد)"}, {"value": "whatsapp", "label": "تأكيد الحجز عبر واتساب"}]}',
 ARRAY['Apple Pay', 'Visa / Mastercard', 'QPay', '0% VAT']
),
('muscat',
 '{"en": "Muscat", "ru": "Маскат", "ar": "مسقط"}',
 '{"en": "Oman", "ru": "Оман", "ar": "عُمان"}',
 'OMR', 'OMR', 0.385, 0.05, 'MCT (Muscat Intl)', 'en', '+968 9123 4567',
 '{"en": "Al Mouj Marina & Daymaniyat", "ru": "Аль-Мудж Марина и острова Дайманият", "ar": "مرسى الموج وجزر الديمانيات"}',
 '{"en": ["Muscat Intl Airport (MCT)", "Al Mouj Marina", "Shatti Al Qurum", "Jebel Akhdar", "Nizwa & Wahiba Sands"], "ru": ["Аэропорт Маската (MCT)", "Аль-Мудж Марина", "Шатти Аль-Курум", "Джебель Ахдар", "Низва и Вахиба"], "ar": ["مطار مسقط الدولي MCT", "مرسى الموج", "شاطئ القرم", "الجبل الأخضر", "نزوى ورمال وهيبة"]}',
 '{"en": [{"value": "deposit", "label": "20% Instant Lock (Apple Pay / Card)"}, {"value": "full", "label": "100% Online (Visa / Mastercard)"}, {"value": "whatsapp", "label": "Confirm via WhatsApp"}], "ru": [{"value": "deposit", "label": "Депозит 20% (Apple Pay / Карта)"}, {"value": "full", "label": "100% оплата картой"}, {"value": "whatsapp", "label": "Подтвердить через WhatsApp"}], "ar": [{"value": "deposit", "label": "عربون فوري 20% (Apple Pay / بطاقة)"}, {"value": "full", "label": "دفع 100% أونلاين (فيزا / ماستركارد)"}, {"value": "whatsapp", "label": "تأكيد الحجز عبر واتساب"}]}',
 ARRAY['Apple Pay', 'Visa / Mastercard', 'Thawani', 'OMR']
)
on conflict (id) do update set
  name = excluded.name,
  country = excluded.country,
  currency = excluded.currency,
  currency_symbol = excluded.currency_symbol,
  usd_rate = excluded.usd_rate,
  vat_rate = excluded.vat_rate,
  airport = excluded.airport,
  default_lang = excluded.default_lang,
  phone_placeholder = excluded.phone_placeholder,
  marina = excluded.marina,
  areas = excluded.areas,
  payment_methods = excluded.payment_methods,
  pay_badges = excluded.pay_badges;

insert into niches (id, name, theme_class, sound_mode, unit_label, badge, hero_title, hero_sub, durations, extra_field, categories, services) values
('yacht',
 '{"en": "Yacht Charter", "ru": "Аренда яхт", "ar": "تأجير اليخوت"}',
 'theme-ocean', 'ocean',
 '{"en": "/ hour", "ru": "/ час", "ar": "/ ساعة"}',
 '{"en": "Private Yacht Charter · Licensed Crew", "ru": "Приватные яхты VIP · Лицензия", "ar": "تأجير يخوت فاخرة · طاقم مرخص"}',
 '{"en": "Sail at sunset. Lock your yacht in 30 seconds.", "ru": "В закатный круиз. Бронь яхты за 30 секунд.", "ar": "أبحر عند الغروب. احجز يختك في 30 ثانية."}',
 '{"en": "Licensed captain, 5-star hospitality crew, fuel, soft drinks and ice included. Instant 20% deposit lock — zero double-bookings.", "ru": "Лицензированный капитан, экипаж 5*, топливо и напитки включены. Мгновенная фиксация слота депозитом 20%.", "ar": "رحلات غروب ساحرة وحفلات خاصة على متن يخوت فاخرة مع قبطان مرخص، طاقم ضيافة 5 نجوم، شواء حي وألعاب مائية."}',
 '[{"value": "2h", "label": {"en": "2h Sunset Cruise", "ru": "2 ч — Закатный круиз", "ar": "ساعتان — رحلة الغروب"}, "mult": 2.0}, {"value": "4h", "label": {"en": "4h Coastal Tour (-10%)", "ru": "4 ч — Морской тур (-10%)", "ar": "4 ساعات — جولة بحرية (-10%)"}, "mult": 3.6}, {"value": "6h", "label": {"en": "6h Island Anchor (-15%)", "ru": "6 ч — Острова (-15%)", "ar": "6 ساعات — جزر وسباحة (-15%)"}, "mult": 5.1}, {"value": "8h", "label": {"en": "8h Full Day VIP (-20%)", "ru": "8 ч — Полный день (-20%)", "ar": "8 ساعات — يوم كامل (-20%)"}, "mult": 6.4}]',
 '{"en": {"label": "Guests Count & Add-ons (Chef / Jet Ski / DJ)", "placeholder": "e.g. 14 guests · Sunset BBQ + 2 Jet Skis"}, "ru": {"label": "Кол-во гостей и опции (Шеф / Гидроцикл / DJ)", "placeholder": "Напр.: 14 гостей · Живой гриль + гидроцикл"}, "ar": {"label": "عدد الضيوف والإضافات (شيف / جيت سكي / دي جي)", "placeholder": "مثال: 14 ضيف · شواء خاص + 2 جيت سكي"}}',
 '[{"id": "all", "en": "All Yachts", "ru": "Все яхты", "ar": "كل اليخوت"}, {"id": "superyacht", "en": "Superyachts 85ft+", "ru": "Суперяхты 85ft+", "ar": "يخوت عملاقة +85 قدم"}, {"id": "flybridge", "en": "Flybridge 55–75ft", "ru": "Флайбридж 55–75ft", "ar": "فلاي بريدج 55-75 قدم"}, {"id": "sport", "en": "Day Cruisers", "ru": "Спорт-круизёры", "ar": "يخوت يومية سريعة"}]',
 '[{"icon": "anchor", "en": ["Captain & 5* Crew", "Licensed marine captain, stewardesses, fuel & soft drinks included."], "ru": ["Капитан и экипаж 5*", "Лицензированный капитан, стюардессы, топливо и напитки включены."], "ar": ["قبطان وطاقم 5 نجوم", "قبطان مرخص وطاقم ضيافة والوقود والمشروبات مشمولة."]}, {"icon": "waves", "en": ["Water Toys & Jet Skis", "Seabob, Jet Ski, inflatable sea pool & paddleboards on board."], "ru": ["Водные развлечения", "Гидроциклы, Seabob, морской бассейн и сапборды на борту."], "ar": ["ألعاب مائية وجيت سكي", "جيت سكي وسي بوب ومسبح بحري عائم على متن اليخت."]}, {"icon": "utensils", "en": ["Private Chef & Live BBQ", "Fresh seafood grill, sushi platters & bespoke event catering."], "ru": ["Личный шеф и BBQ", "Свежие морепродукты на гриле, суши-сеты и VIP-кейтеринг."], "ar": ["شيف خاص وشواء حي", "مأكولات بحرية طازجة وبوفيه فاخر للمناسبات الخاصة."]}, {"icon": "music", "en": ["Sunset & Red-Carpet Events", "Club-grade JL Audio, underwater LED lights & yacht decor."], "ru": ["Вечеринки и закаты", "Клубный звук JL Audio, подводная LED-подсветка и декор."], "ar": ["حفلات الغروب والمناسبات", "نظام صوتي فاخر وإضاءة تحت الماء وتجهيز للحفلات."]}]'
),
('chauffeur',
 '{"en": "Chauffeur Service", "ru": "Водитель / Трансфер", "ar": "سائق خاص / توصيل"}',
 'theme-gold', 'lounge',
 '{"en": "/ 5 hrs", "ru": "/ 5 часов", "ar": "/ 5 ساعات"}',
 '{"en": "Private Chauffeur · 24/7 Dispatch", "ru": "Личный водитель VIP · 24/7", "ar": "سائق خاص VIP · على مدار الساعة"}',
 '{"en": "Executive chauffeur. Reserved in 30 seconds.", "ru": "Флагман с водителем. Бронь за 30 секунд.", "ar": "سائق خاص فاخر. احجز رحلتك في 30 ثانية."}',
 '{"en": "Uniformed protocol drivers, live flight tracking, 90 min complimentary airport waiting, and 2025–2026 Maybach & Rolls-Royce fleet.", "ru": "Водители в костюмах, контроль рейсов, 90 минут ожидания в аэропорту и автопарк 2025–2026 года.", "ar": "أرقى خدمة سائق خاص لرجال الأعمال وكبار الشخصيات: استقبال المطار، اجتماعات الأعمال، والرحلات الفاخرة بأحدث موديلات 2025–2026."}',
 '[{"value": "airport", "label": {"en": "Airport VIP (One Way)", "ru": "VIP-трансфер (Аэропорт)", "ar": "توصيل المطار VIP"}, "mult": 0.45}, {"value": "5h", "label": {"en": "5 Hours Chauffeur", "ru": "5 часов с водителем", "ar": "5 ساعات مع سائق"}, "mult": 1.0}, {"value": "10h", "label": {"en": "10 Hours Full Day", "ru": "10 часов (Полный день)", "ar": "10 ساعات (يوم كامل)"}, "mult": 1.75}, {"value": "intercity", "label": {"en": "Inter-City / Umrah VIP", "ru": "Межгород / Умра VIP", "ar": "بين المدن / العمرة VIP"}, "mult": 1.45}]',
 '{"en": {"label": "Flight Number / Welcome Sign Name (Optional)", "placeholder": "e.g. EK 204 · Mr. Al-Mansoor"}, "ru": {"label": "Номер рейса / Имя на табличке (по желанию)", "placeholder": "Напр.: EK 204 · Alexey"}, "ar": {"label": "رقم الرحلة / الاسم على لوحة الاستقبال (اختياري)", "placeholder": "مثال: SV 102 · الشيخ منصور"}}',
 '[{"id": "all", "en": "All Fleet", "ru": "Весь парк", "ar": "الكل"}, {"id": "sedan", "en": "Flagship Sedans", "ru": "Люкс-седаны", "ar": "سيدان فاخرة"}, {"id": "suv", "en": "VIP SUVs", "ru": "VIP Внедорожники", "ar": "دفع رباعي VIP"}, {"id": "van", "en": "Executive Vans", "ru": "VIP Минивэны", "ar": "فان عائلي VIP"}]',
 '[{"icon": "plane-landing", "en": ["Airport Meet & Greet", "90 min free flight-delay waiting & private terminal escort."], "ru": ["Встреча в аэропорту", "90 минут бесплатного ожидания и встреча с табличкой."], "ar": ["استقبال المطار", "90 دقيقة انتظار مجاني مع تتبع حي للرحلات."]}, {"icon": "briefcase", "en": ["Executive Roadshows", "Dedicated hourly chauffeur for board meetings & delegations."], "ru": ["Деловые поездки", "Почасовой водитель для встреч, форумов и делегаций."], "ar": ["اجتماعات الأعمال", "سائق خاص بالساعة لكبار التنفيذيين والوفود."]}, {"icon": "compass", "en": ["City & Cultural Tours", "Private tailored itineraries at your own pace with VIP comfort."], "ru": ["Приватные туры", "Индивидуальные маршруты по главным локациям города."], "ar": ["جولات خاصة", "جولات سياحية فاخرة مصممة حسب جدولك الخاص."]}, {"icon": "map-pin", "en": ["Inter-City & VIP Transfers", "Seamless long-distance comfort between major cities & sanctuaries."], "ru": ["Межгород VIP", "Комфортные поездки между городами от двери до двери."], "ar": ["تنقل بين المدن", "رحلات فاخرة ومريحة بين المدن والمقدسات."]}]'
),
('rental',
 '{"en": "Car Rental", "ru": "Аренда авто", "ar": "تأجير سيارات"}',
 'theme-carbon', 'lounge',
 '{"en": "/ day", "ru": "/ сутки", "ar": "/ يوم"}',
 '{"en": "Self-Drive Exotics · 30-Min Door Delivery", "ru": "Аренда суперкаров · Доставка за 30 мин", "ar": "تأجير سيارات فاخرة · توصيل خلال 30 دقيقة"}',
 '{"en": "Iconic supercars. Delivered in 30 minutes.", "ru": "Суперкары к вашему отелю за 30 минут.", "ar": "أفخم السيارات الرياضية لباب فندقك خلال 30 دقيقة."}',
 '{"en": "Full comprehensive insurance, 250 km/day included, transparent contract and instant slot lock with 20% deposit.", "ru": "Полная страховка КАСКО, 250 км/сутки включено, прозрачный договор и мгновенная фиксация авто.", "ar": "تأجير سيارات رياضية وفارهة مع توصيل فوري إلى الفندق أو المطار خلال 30 دقيقة. تأمين شامل وخدمة دعم على مدار الساعة."}',
 '[{"value": "1d", "label": {"en": "1 Day (250 km incl.)", "ru": "1 сутки (250 км)", "ar": "يوم واحد (250 كم)"}, "mult": 1.0}, {"value": "3d", "label": {"en": "3 Days Weekend (-10%)", "ru": "3 дня Уикенд (-10%)", "ar": "3 أيام (-10%)"}, "mult": 2.7}, {"value": "7d", "label": {"en": "7 Days Weekly (-20%)", "ru": "7 дней Неделя (-20%)", "ar": "أسبوع VIP (-20%)"}, "mult": 5.6}, {"value": "30d", "label": {"en": "Monthly VIP (-35%)", "ru": "Месяц VIP (-35%)", "ar": "إيجار شهري (-35%)"}, "mult": 19.5}]',
 '{"en": {"label": "Hotel / Delivery Address & License Country", "placeholder": "e.g. Atlantis The Royal · UK / GCC License"}, "ru": {"label": "Отель / Адрес доставки и страна прав", "placeholder": "Напр.: Address Downtown · Права РФ/Межд."}, "ar": {"label": "اسم الفندق / عنوان التوصيل ونوع الرخصة", "placeholder": "مثال: فندق فورسيزونز · رخصة خليجية/دولية"}}',
 '[{"id": "all", "en": "All Cars", "ru": "Все авто", "ar": "الكل"}, {"id": "supercar", "en": "Supercars", "ru": "Суперкары", "ar": "سيارات رياضية"}, {"id": "suv", "en": "Luxury SUVs", "ru": "Люкс SUV", "ar": "دفع رباعي فاخر"}, {"id": "sedan", "en": "Grand Tourers", "ru": "Люкс-седаны", "ar": "سيدان فاخرة"}]',
 '[{"icon": "zap", "en": ["30-Min Delivery", "Delivered spotless directly to your hotel lobby or terminal."], "ru": ["Доставка за 30 мин", "Подаём идеально чистое авто к вашему отелю или в аэропорт."], "ar": ["توصيل خلال 30 دقيقة", "توصيل فوري للسيارة إلى باب الفندق أو المطار."]}, {"icon": "shield-check", "en": ["Full Insurance", "Comprehensive GCC insurance & 24/7 roadside assistance included."], "ru": ["Полная страховка", "КАСКО и круглосуточная техподдержка уже в стоимости."], "ar": ["تأمين شامل", "تأمين شامل ومساعدة على الطريق على مدار الساعة."]}, {"icon": "key-round", "en": ["No Hidden Fees", "Transparent daily mileage, instant deposit release on return."], "ru": ["Без скрытых доплат", "Прозрачный пробег и быстрый возврат депозита."], "ar": ["أسعار شفافة", "بدون رسوم خفية واسترداد فوري للتأمين."]}, {"icon": "sparkles", "en": ["2025–2026 Specs", "Low-mileage flagship models in bespoke factory colors."], "ru": ["Модели 2025–2026", "Только свежие флагманы с минимальным пробегом."], "ar": ["موديلات 2025–2026", "أحدث الموديلات بألوان ومواصفات حصرية."]}]'
),
('stays',
 '{"en": "Villas & Hotels", "ru": "Виллы и Отели", "ar": "فلل وفنادق"}',
 'theme-bronze', 'lounge',
 '{"en": "/ night", "ru": "/ ночь", "ar": "/ ليلة"}',
 '{"en": "Private Villas & Penthouses · Direct Owner Rates", "ru": "Приватные виллы и пентхаусы · Без комиссий", "ar": "فلل خاصة وبنتهاوس فاخر · حجز مباشر"}',
 '{"en": "Private beachfront villas. Direct booking.", "ru": "Приватные виллы у моря без комиссий.", "ar": "فلل شاطئية خاصة وأجنحة بنتهاوس بحجز مباشر."}',
 '{"en": "Save 15–20% vs booking portals. Heated private pools, 24/7 butler service, and complimentary airport chauffeur.", "ru": "Экономия 15–20% без наценок агрегаторов. Подогреваемый приватный бассейн, батлер 24/7 и трансфер.", "ar": "مجموعة مختارة من أرقى الفلل الشاطئية بمسبح خاص والأجنحة الفندقية مع خادم شخصي وشيف وتوصيل فاخر من المطار."}',
 '[{"value": "2n", "label": {"en": "2 Nights Escape", "ru": "2 ночи — Уикенд", "ar": "ليلتان — إقامة فاخرة"}, "mult": 2.0}, {"value": "4n", "label": {"en": "4 Nights Stay (-8%)", "ru": "4 ночи (-8%)", "ar": "4 ليالٍ (-8%)"}, "mult": 3.68}, {"value": "7n", "label": {"en": "7 Nights Weekly (-15%)", "ru": "7 ночей (-15%)", "ar": "7 ليالٍ (-15%)"}, "mult": 5.95}, {"value": "14n", "label": {"en": "14 Nights VIP (-25%)", "ru": "14 ночей (-25%)", "ar": "14 ليلة (-25%)"}, "mult": 10.5}]',
 '{"en": {"label": "Guests Count & Special Requests (Butler / Chef)", "placeholder": "e.g. 6 guests · Late check-in + Airport S-Class"}, "ru": {"label": "Гости и пожелания (Батлер / Шеф / Трансфер)", "placeholder": "Напр.: 6 гостей · Поздний заезд + трансфер"}, "ar": {"label": "عدد الضيوف والطلبات الخاصة (شيف / توصيل)", "placeholder": "مثال: 6 ضيوف · تسجيل دخول متأخر + توصيل مطار"}}',
 '[{"id": "all", "en": "All Stays", "ru": "Все объекты", "ar": "الكل"}, {"id": "villa", "en": "Beachfront Villas", "ru": "Виллы у моря", "ar": "فلل شاطئية"}, {"id": "penthouse", "en": "Sky Penthouses", "ru": "Пентхаусы", "ar": "بنتهاوس"}, {"id": "resort", "en": "Desert & Private Suites", "ru": "Резиденции", "ar": "أجنحة ومنتجعات"}]',
 '[{"icon": "home", "en": ["Direct Owner Rates", "Save 15–20% vs booking portals with instant confirmation."], "ru": ["Цены без комиссий", "Экономия 15–20% без наценок агрегаторов."], "ar": ["أسعار مباشرة بدون عمولة", "وفّر حتى 20% مقارنة بمواقع الحجز مع تأكيد فوري."]}, {"icon": "sparkles", "en": ["24/7 Private Butler", "Daily housekeeping, breakfast chef & bespoke concierge."], "ru": ["Батлер 24/7", "Ежедневная уборка, завтраки от шефа и консьерж."], "ar": ["خادم شخصي 24/7", "تنظيف يومي وإفطار خاص وخدمة كونسيرج فاخرة."]}, {"icon": "plane-landing", "en": ["VIP Airport Pickup", "Complimentary luxury SUV transfer for 4+ night stays."], "ru": ["VIP-трансфер", "Бесплатная встреча в аэропорту от 4 ночей."], "ar": ["توصيل مطار VIP", "توصيل فاخر مجاني من المطار للإقامات 4 ليالٍ فأكثر."]}, {"icon": "shield-check", "en": ["Verified & Private", "Gated security, private beach access & heated pools."], "ru": ["Приватность и охрана", "Закрытая территория, свой пляж и подогреваемый бассейн."], "ar": ["خصوصية وأمان تام", "مجمع محروس، شاطئ خاص ومسبح مدفأ."]}]'
)
on conflict (id) do update set
  name = excluded.name,
  theme_class = excluded.theme_class,
  sound_mode = excluded.sound_mode,
  unit_label = excluded.unit_label,
  badge = excluded.badge,
  hero_title = excluded.hero_title,
  hero_sub = excluded.hero_sub,
  durations = excluded.durations,
  extra_field = excluded.extra_field,
  categories = excluded.categories,
  services = excluded.services;
