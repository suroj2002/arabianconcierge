-- ============================================================
-- GCC Luxury Concierge Platform (V5 Upgrade)
-- Omnichannel 24/7 AI Sales Closer, Voice/WhatsApp CRM & TDRA Compliance
-- Run AFTER platform/supabase/schema.sql in Supabase SQL Editor
-- ============================================================

-- ============================================================
-- 1. NEW ENUMS (Idempotent)
-- ============================================================
do $$ begin
  create type lead_stage as enum (
    'new',
    'qualifying',
    'hot',
    'payment_sent',
    'booked',
    'lost',
    'do_not_contact'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type comm_channel as enum (
    'web_chat',
    'web_voice',
    'whatsapp',
    'phone_call',
    'telegram'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type call_direction as enum (
    'inbound',
    'outbound_callback',
    'web_webrtc'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type followup_status as enum (
    'pending',
    'processing',
    'completed',
    'skipped_compliance',
    'cancelled',
    'failed'
  );
exception when duplicate_object then null; end $$;

-- ============================================================
-- 2. MULTI-TENANT AUTH & VOICE SETTINGS ON OPERATORS
-- ============================================================
alter table operators
  add column if not exists owner_user_id uuid,
  add column if not exists usdt_bep20_wallet text,
  add column if not exists whatsapp_phone_number_id text,      -- Meta WhatsApp Cloud API Phone Number ID
  add column if not exists whatsapp_waba_id text,              -- Meta WhatsApp Business Account ID
  add column if not exists sip_caller_id text,                 -- Licensed local UAE/KSA SIP DID (+9714... / +96611...)
  add column if not exists voice_provider text default 'gemini_live', -- 'gemini_live' | 'retell' | 'vapi' | 'elevenlabs'
  add column if not exists voice_personas jsonb default '{"en":"Charon","ru":"Charon","ar":"Charon"}'::jsonb,
  add column if not exists ai_max_discount_pct numeric(4,2) default 0.00, -- Hard ceiling so AI never gives unauthorized discounts
  add column if not exists timezone text default 'Asia/Dubai';

create index if not exists idx_operators_owner_user on operators(owner_user_id);

-- ============================================================
-- 3. REAL ITEM VARIANTS (Per-Color / Plate / Hull Inventory)
-- Solves: "Black Huracan is booked, Red Huracan is free right now"
-- ============================================================
create table if not exists item_variants (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  operator_id uuid not null references operators(id) on delete cascade,
  sku_or_plate text,                           -- Internal plate/hull ID (never shown publicly if confidential)
  label jsonb not null,                        -- {"en":"Rosso Corsa Red","ru":"Красный Rosso","ar":"أحمر روسو"}
  color_hex text default '#18181b',
  price_delta_cents integer default 0,         -- Optional surcharge for bespoke edition
  images jsonb default '{}'::jsonb,
  status item_status default 'available',
  sort_order integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_item_variants_item on item_variants(item_id, status);
create index if not exists idx_item_variants_operator on item_variants(operator_id);

alter table bookings
  add column if not exists variant_id uuid references item_variants(id) on delete set null;

alter table availability_blocks
  add column if not exists variant_id uuid references item_variants(id) on delete cascade;

-- ============================================================
-- 4. BROKER KNOWLEDGE BASE & OBJECTION PLAYBOOK (RAG for AI Closer)
-- Ensures AI persuades using ONLY verified broker terms (zero hallucination)
-- ============================================================
create table if not exists operator_knowledge (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  item_id uuid references items(id) on delete cascade,         -- NULL = applies to whole company; set = specific yacht/car
  category text not null,                                      -- 'policy' | 'faq' | 'objection_handling' | 'upsell_addon' | 'insurance_deposit'
  title text not null,
  content jsonb not null,                                      -- {"en":"...","ru":"...","ar":"..."}
  structured_facts jsonb default '{}'::jsonb,                  -- e.g. {"security_deposit_aed": 5000, "min_age": 21, "km_per_day": 250, "extra_km_aed": 15}
  is_active boolean default true,
  priority integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_operator_knowledge_lookup on operator_knowledge(operator_id, category, is_active);

-- ============================================================
-- 5. LEADS (CRM Profile, Buying Signals & GCC TDRA Compliance)
-- ============================================================
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  phone_e164 text not null,                                    -- Normalized +971501234567
  whatsapp_wa_id text,
  full_name text,
  email text,
  preferred_lang text default 'en',                            -- Auto-detected: 'en' | 'ru' | 'ar'
  stage lead_stage default 'new',
  intent_score integer default 20 check (intent_score between 0 and 100),
  source_channel comm_channel default 'web_chat',
  interested_item_id uuid references items(id) on delete set null,
  interested_variant_id uuid references item_variants(id) on delete set null,
  desired_start_date date,
  desired_duration text,
  estimated_value_cents integer,
  currency text default 'AED',
  objections_noted text[],                                     -- e.g. ARRAY['price_high', 'wants_no_security_deposit']
  ai_notes text,                                               -- Running CRM memory across calls + WhatsApp

  -- UAE TDRA / KSA CST Legal & Opt-In Safeguards
  call_consent boolean default false,
  consent_source text,                                         -- 'web_callback_request' | 'inbound_caller' | 'whatsapp_explicit_request'
  consent_recorded_at timestamptz,
  consent_ip text,
  dncr_checked_at timestamptz,
  dncr_blocked boolean default false,
  whatsapp_window_expires_at timestamptz,                      -- Meta 24-hour free customer-service reply window

  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  converted_booking_id uuid references bookings(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (operator_id, phone_e164)
);

create index if not exists idx_leads_operator_stage on leads(operator_id, stage, intent_score desc);
create index if not exists idx_leads_phone on leads(phone_e164);

alter table bookings
  add column if not exists lead_id uuid references leads(id) on delete set null;

-- ============================================================
-- 6. OMNICHANNEL CONVERSATIONS & MESSAGES (With Human Handoff)
-- ============================================================
create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  channel comm_channel not null,
  external_thread_id text,                                     -- WhatsApp conversation ID / Web sessionId / Call SID
  lang text default 'en',
  ai_status text default 'active',                             -- 'active' | 'paused_human_takeover' | 'closed'
  ai_paused_until timestamptz,                                 -- Auto-pauses AI when human broker replies manually
  handoff_requested boolean default false,
  handoff_reason text,
  unread_operator_count integer default 0,
  last_message_at timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_conversations_operator_active on conversations(operator_id, ai_status, last_message_at desc);
create index if not exists idx_conversations_lead on conversations(lead_id);

create table if not exists conversation_messages (
  id bigserial primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  operator_id uuid not null references operators(id) on delete cascade,
  sender_role text not null,                                   -- 'lead' | 'ai' | 'operator' | 'system'
  content text not null,
  media_url text,
  detected_lang text,
  tool_actions jsonb default '[]'::jsonb,                      -- e.g. [{"tool":"check_availability"},{"tool":"create_deposit_hold","booking_id":"..."}]
  model_used text,
  tokens_used integer,
  latency_ms integer,
  external_msg_id text,                                        -- Meta wamid.* for delivery/read receipts
  delivery_status text default 'sent',                         -- 'queued' | 'sent' | 'delivered' | 'read' | 'failed'
  created_at timestamptz default now()
);

create index if not exists idx_conv_messages_thread on conversation_messages(conversation_id, created_at asc);

-- ============================================================
-- 7. VOICE CALLS (Inbound Answering + Instant Lead Callbacks)
-- ============================================================
create table if not exists voice_calls (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  conversation_id uuid references conversations(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  direction call_direction not null,
  provider text not null,                                      -- 'gemini_live' | 'retell' | 'vapi' | 'elevenlabs'
  provider_call_id text unique,
  from_number text,
  to_number text,
  lang text default 'en',
  status text default 'initiated',                             -- 'initiated' | 'ringing' | 'in_progress' | 'completed' | 'no_answer' | 'busy' | 'failed'
  duration_sec integer default 0,
  cost_cents_usd integer default 0,                            -- Track exact AI + telephony cost per call
  recording_url text,
  transcript text,
  ai_summary text,
  outcome text,                                                -- 'deposit_link_sent_whatsapp' | 'booked' | 'callback_later' | 'transferred_to_human' | 'not_interested'
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists idx_voice_calls_operator on voice_calls(operator_id, created_at desc);
create index if not exists idx_voice_calls_lead on voice_calls(lead_id);

-- ============================================================
-- 8. AUTOMATED FOLLOW-UP & MISSED-LEAD RECOVERY QUEUE
-- ============================================================
create table if not exists followup_tasks (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operators(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  booking_id uuid references bookings(id) on delete cascade,
  trigger_reason text not null,                                -- 'instant_callback_request' | 'missed_inbound_call' | 'unanswered_whatsapp_2m' | 'hold_expiring_10m'
  action_channel comm_channel not null,                        -- 'phone_call' | 'whatsapp'
  scheduled_for timestamptz not null,
  attempts integer default 0,
  max_attempts integer default 2,
  status followup_status default 'pending',
  payload jsonb default '{}'::jsonb,
  last_error text,
  executed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_followup_due on followup_tasks(status, scheduled_for asc)
  where status = 'pending';

-- ============================================================
-- 9. GCC / UAE TDRA CALL-WINDOW COMPLIANCE FUNCTION
-- Blocks cold/scheduled outbound calls outside 09:00-18:00 local time
-- or if DNCR-blocked / no consent, while allowing immediate opt-in callbacks
-- ============================================================
create or replace function can_place_outbound_ai_call(
  p_lead_id uuid,
  p_is_instant_user_callback boolean default false
) returns jsonb language plpgsql stable as $$
declare
  v_lead leads%rowtype;
  v_tz text;
  v_local_now timestamp;
  v_hour integer;
begin
  select * into v_lead from leads where id = p_lead_id;
  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'lead_not_found');
  end if;

  if v_lead.stage = 'do_not_contact' or v_lead.dncr_blocked then
    return jsonb_build_object('allowed', false, 'reason', 'dncr_or_opted_out');
  end if;

  if not v_lead.call_consent then
    return jsonb_build_object('allowed', false, 'reason', 'missing_call_consent');
  end if;

  -- If the client literally just clicked "Call Me Now" within the last 10 minutes, allow callback
  if p_is_instant_user_callback
     and v_lead.consent_recorded_at is not null
     and v_lead.consent_recorded_at >= now() - interval '10 minutes' then
    return jsonb_build_object('allowed', true, 'reason', 'instant_user_requested_callback');
  end if;

  select coalesce(timezone, 'Asia/Dubai') into v_tz from operators where id = v_lead.operator_id;
  v_local_now := now() at time zone v_tz;
  v_hour := extract(hour from v_local_now);

  -- UAE TDRA telemarketing safe window: 09:00 - 18:00 local time
  if v_hour < 9 or v_hour >= 18 then
    return jsonb_build_object('allowed', false, 'reason', 'outside_09_18_local_window');
  end if;

  return jsonb_build_object('allowed', true, 'reason', 'compliant_window');
end;
$$;

-- ============================================================
-- 10. ROW LEVEL SECURITY (Multi-Tenant Isolation via owner_user_id)
-- ============================================================
alter table item_variants enable row level security;
drop policy if exists "public_read_item_variants" on item_variants;
create policy "public_read_item_variants" on item_variants for select using (status != 'inactive');
drop policy if exists "operator_manage_item_variants" on item_variants;
create policy "operator_manage_item_variants" on item_variants for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table operator_knowledge enable row level security;
drop policy if exists "operator_manage_knowledge" on operator_knowledge;
create policy "operator_manage_knowledge" on operator_knowledge for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table leads enable row level security;
drop policy if exists "operator_manage_leads" on leads;
create policy "operator_manage_leads" on leads for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table conversations enable row level security;
drop policy if exists "operator_manage_conversations" on conversations;
create policy "operator_manage_conversations" on conversations for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table conversation_messages enable row level security;
drop policy if exists "operator_manage_conv_messages" on conversation_messages;
create policy "operator_manage_conv_messages" on conversation_messages for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table voice_calls enable row level security;
drop policy if exists "operator_manage_voice_calls" on voice_calls;
create policy "operator_manage_voice_calls" on voice_calls for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

alter table followup_tasks enable row level security;
drop policy if exists "operator_manage_followups" on followup_tasks;
create policy "operator_manage_followups" on followup_tasks for all using (
  operator_id in (select id from operators where id = auth.uid() or owner_user_id = auth.uid())
);

-- Updated_at triggers for new tables
drop trigger if exists item_variants_updated_at on item_variants;
create trigger item_variants_updated_at before update on item_variants for each row execute function update_updated_at();

drop trigger if exists operator_knowledge_updated_at on operator_knowledge;
create trigger operator_knowledge_updated_at before update on operator_knowledge for each row execute function update_updated_at();

drop trigger if exists leads_updated_at on leads;
create trigger leads_updated_at before update on leads for each row execute function update_updated_at();

drop trigger if exists conversations_updated_at on conversations;
create trigger conversations_updated_at before update on conversations for each row execute function update_updated_at();

drop trigger if exists followup_tasks_updated_at on followup_tasks;
create trigger followup_tasks_updated_at before update on followup_tasks for each row execute function update_updated_at();
