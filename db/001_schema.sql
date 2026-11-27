-- SwasthVaani database schema
-- Target: Supabase (Postgres 15+)
-- Safe to re-run: this file drops and recreates the tables.
--
-- Security model:
--   * RLS is enabled on every table and NO policies are defined.
--   * That means the anon and authenticated keys can read nothing.
--   * The app talks to the database only from the Next.js server using the
--     service_role key, which bypasses RLS.
--   * Every query in the app is scoped by clinic_id or doctor_id in code.
--   * Never ship the service_role key to the browser.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- reset
-- ---------------------------------------------------------------------------
drop table if exists audit_log cascade;
drop table if exists reminders cascade;
drop table if exists inbound_messages cascade;
drop table if exists deliveries cascade;
drop table if exists care_plans cascade;
drop table if exists followup_questions cascade;
drop table if exists facts cascade;
drop table if exists utterances cascade;
drop table if exists phone_verifications cascade;
drop table if exists consents cascade;
drop table if exists visits cascade;
drop table if exists patients cascade;
drop table if exists staff cascade;
drop table if exists clinics cascade;

drop type if exists staff_role;
drop type if exists visit_status;
drop type if exists fact_source;
drop type if exists delivery_status;
drop type if exists reply_status;

-- ---------------------------------------------------------------------------
-- types
-- ---------------------------------------------------------------------------
create type staff_role as enum ('platform_admin', 'phc_admin', 'doctor');
create type visit_status as enum ('draft', 'recording', 'review', 'awaiting_confirm', 'sent', 'closed');
create type fact_source as enum ('patient', 'doctor', 'inferred');
create type delivery_status as enum ('queued', 'sent', 'delivered', 'confirmed', 'failed');
create type reply_status as enum ('new', 'seen', 'called', 'closed');

-- ---------------------------------------------------------------------------
-- clinics
-- ---------------------------------------------------------------------------
create table clinics (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,              -- PHC-1042
  name        text not null,
  district    text,
  state       text not null default 'Karnataka',
  phone       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- staff: platform admin, PHC admin, doctor
-- ---------------------------------------------------------------------------
create table staff (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,           -- PLT-0001, ADM-1042, DR-1042-07
  clinic_id      uuid references clinics(id) on delete cascade,
  role           staff_role not null,
  full_name      text not null,
  username       text not null unique,
  password_hash  text not null,                  -- bcrypt, $2a$
  is_active      boolean not null default true,
  created_by     uuid references staff(id) on delete set null,
  last_login_at  timestamptz,
  created_at     timestamptz not null default now(),
  constraint staff_clinic_chk check (
    (role = 'platform_admin' and clinic_id is null)
    or (role <> 'platform_admin' and clinic_id is not null)
  )
);

create index staff_clinic_idx on staff (clinic_id);
create index staff_role_idx on staff (role);

-- ---------------------------------------------------------------------------
-- patients: no login. Telegram is their only surface.
-- ---------------------------------------------------------------------------
create table patients (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique,       -- PT-7F3K9Q, random
  clinic_id          uuid not null references clinics(id) on delete cascade,
  full_name          text not null,
  phone              text not null,
  phone_verified     boolean not null default false,
  phone_verified_at  timestamptz,
  telegram_chat_id   bigint,
  preferred_language text not null default 'kn',
  year_of_birth      int,
  created_by         uuid references staff(id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (clinic_id, phone)
);

create index patients_clinic_idx on patients (clinic_id);
create index patients_phone_idx on patients (phone);
create index patients_telegram_idx on patients (telegram_chat_id);

-- ---------------------------------------------------------------------------
-- proxies: family members or caregivers acting for a patient
-- (patterns.md: make proxy identity, scope and the person being acted for explicit)
-- ---------------------------------------------------------------------------
create table proxies (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references patients(id) on delete cascade,
  full_name   text not null,
  phone       text,
  scope       text not null check (scope in ('receive_plan', 'make_decisions', 'both')),
  created_by  uuid references staff(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index proxies_patient_idx on proxies (patient_id);

alter table proxies enable row level security;

-- ---------------------------------------------------------------------------
-- visits
-- ---------------------------------------------------------------------------
create table visits (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,        -- VS-20261125-0001
  clinic_id         uuid not null references clinics(id) on delete cascade,
  patient_id        uuid not null references patients(id) on delete cascade,
  doctor_id         uuid not null references staff(id) on delete restrict,
  status            visit_status not null default 'draft',
  chief_complaint   text,
  started_at        timestamptz not null default now(),
  approved_at       timestamptz,
  sent_at           timestamptz,
  duration_seconds  int,
  proxy_id          uuid references proxies(id) on delete set null
);

create index visits_clinic_idx on visits (clinic_id);
create index visits_doctor_idx on visits (doctor_id);
create index visits_patient_idx on visits (patient_id);
create index visits_status_idx on visits (status);

-- ---------------------------------------------------------------------------
-- utterances: one row per recorded segment. This is the provenance layer.
-- ---------------------------------------------------------------------------
create table utterances (
  id                 uuid primary key default gen_random_uuid(),
  visit_id           uuid not null references visits(id) on delete cascade,
  speaker            text not null check (speaker in ('patient', 'doctor')),
  kind               text not null default 'answer'
                     check (kind in ('complaint', 'answer', 'followup', 'advice', 'confirmation')),
  seq                int not null,
  audio_path         text,                       -- storage path, private bucket
  audio_seconds      numeric(6, 2),
  transcript_original text,                      -- Kannada, verbatim
  transcript_en      text,                       -- working translation for the doctor
  confidence         numeric(4, 3),
  start_ms           int,
  end_ms             int,
  created_at         timestamptz not null default now(),
  unique (visit_id, seq)
);

create index utterances_visit_idx on utterances (visit_id);

-- ---------------------------------------------------------------------------
-- facts: structured lines shown to the doctor, each traceable to one utterance
-- ---------------------------------------------------------------------------
create table facts (
  id                uuid primary key default gen_random_uuid(),
  visit_id          uuid not null references visits(id) on delete cascade,
  utterance_id      uuid references utterances(id) on delete set null,
  label             text not null,               -- complaint, duration, severity, medicine, allergy
  value             text,
  normalized_value  text,                        -- e.g. 3 days -> P3D
  source            fact_source not null default 'patient',
  confidence        numeric(4, 3),
  char_start        int,
  char_end          int,
  doctor_edited     boolean not null default false,
  is_red_flag       boolean not null default false,
  red_flag_rule     text,
  -- amendment tracking (patterns.md: signed/acted-on records need approved correction workflow)
  amended_of        uuid references facts(id) on delete set null,
  amended_at        timestamptz,
  amended_by        uuid references staff(id) on delete set null,
  amendment_reason  text,
  -- red flag lifecycle (patterns.md: distinguish seen, acknowledged, acted on, resolved)
  acknowledged_at   timestamptz,
  acknowledged_by   uuid references staff(id) on delete set null,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now()
);

create index facts_visit_idx on facts (visit_id);
create index facts_red_flag_idx on facts (visit_id) where is_red_flag;
create index facts_red_flag_open_idx on facts (visit_id) where is_red_flag and resolved_at is null;
create index facts_amended_of_idx on facts (amended_of) where amended_of is not null;

-- ---------------------------------------------------------------------------
-- follow-up questions asked by the app, one at a time
-- ---------------------------------------------------------------------------
create table followup_questions (
  id                 uuid primary key default gen_random_uuid(),
  visit_id           uuid not null references visits(id) on delete cascade,
  seq                int not null,
  question_kn        text not null,
  question_en        text,
  answer_utterance_id uuid references utterances(id) on delete set null,
  answer_yes_no      boolean,
  asked_at           timestamptz not null default now(),
  unique (visit_id, seq)
);

-- ---------------------------------------------------------------------------
-- consents (DPDP Act: capture before recording)
-- ---------------------------------------------------------------------------
create table consents (
  id            uuid primary key default gen_random_uuid(),
  patient_id    uuid not null references patients(id) on delete cascade,
  visit_id      uuid references visits(id) on delete cascade,
  consent_type  text not null check (consent_type in ('recording', 'storage', 'messaging')),
  granted       boolean not null,
  method        text,                            -- verbal_witnessed, telegram_tap
  recorded_by   uuid references staff(id) on delete set null,
  granted_at    timestamptz not null default now()
);

create index consents_patient_idx on consents (patient_id);

-- ---------------------------------------------------------------------------
-- optional SMS OTP (tier 3 only). Codes are stored hashed.
-- ---------------------------------------------------------------------------
create table phone_verifications (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid references patients(id) on delete cascade,
  phone        text not null,
  code_hash    text not null,
  expires_at   timestamptz not null,
  attempts     int not null default 0,
  verified_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index phone_verifications_phone_idx on phone_verifications (phone);

-- ---------------------------------------------------------------------------
-- care plan: what the doctor approved and the patient confirmed
-- ---------------------------------------------------------------------------
create table care_plans (
  id                     uuid primary key default gen_random_uuid(),
  visit_id               uuid not null unique references visits(id) on delete cascade,
  advice_en              text,
  advice_kn              text,
  medicines              jsonb not null default '[]'::jsonb,
  -- [{"name":"ORS","dose":"1 packet","times":["morning","night"],"days":3,"pictogram":"sachet"}]
  warning_signs_kn       text,
  recheck_days           int,
  recheck_on             date,
  confirmed_by_patient   boolean not null default false,
  confirmed_at           timestamptz,
  created_at             timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- deliveries: what left the clinic and whether it arrived
-- ---------------------------------------------------------------------------
create table deliveries (
  id                   uuid primary key default gen_random_uuid(),
  visit_id             uuid not null references visits(id) on delete cascade,
  channel              text not null default 'telegram' check (channel in ('telegram', 'sms', 'whatsapp')),
  chat_id              bigint,
  status               delivery_status not null default 'queued',
  voice_path           text,
  card_path            text,
  text_kn              text,
  external_message_id  text,
  sent_at              timestamptz,
  confirmed_at         timestamptz,
  error                text
);

create index deliveries_visit_idx on deliveries (visit_id);

-- ---------------------------------------------------------------------------
-- inbound messages from the patient
-- ---------------------------------------------------------------------------
create table inbound_messages (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        uuid references clinics(id) on delete cascade,
  patient_id       uuid references patients(id) on delete set null,
  visit_id         uuid references visits(id) on delete set null,
  telegram_chat_id bigint,
  body             text,
  audio_path       text,
  transcript_kn    text,
  status           reply_status not null default 'new',
  danger_flag      boolean not null default false,
  handled_by       uuid references staff(id) on delete set null,
  created_at       timestamptz not null default now()
);

create index inbound_clinic_idx on inbound_messages (clinic_id, status);
create index inbound_chat_idx on inbound_messages (telegram_chat_id);

-- ---------------------------------------------------------------------------
-- recheck reminders
-- ---------------------------------------------------------------------------
create table reminders (
  id          uuid primary key default gen_random_uuid(),
  visit_id    uuid not null references visits(id) on delete cascade,
  due_on      date not null,
  message_kn  text,
  status      text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  sent_at     timestamptz
);

create index reminders_due_idx on reminders (status, due_on);

-- ---------------------------------------------------------------------------
-- audit log: who did what, for support and for the pitch
-- ---------------------------------------------------------------------------
create table audit_log (
  id          bigserial primary key,
  actor_id    uuid references staff(id) on delete set null,
  actor_role  staff_role,
  clinic_id   uuid,
  action      text not null,                     -- visit.approved, delivery.sent, admin.login
  entity      text,
  entity_id   uuid,
  meta        jsonb not null default '{}'::jsonb,
  at          timestamptz not null default now()
);

create index audit_clinic_idx on audit_log (clinic_id, at desc);

-- ---------------------------------------------------------------------------
-- lock everything down
-- ---------------------------------------------------------------------------
alter table clinics             enable row level security;
alter table staff               enable row level security;
alter table patients            enable row level security;
alter table proxies             enable row level security;
alter table visits              enable row level security;
alter table utterances          enable row level security;
alter table facts               enable row level security;
alter table followup_questions  enable row level security;
alter table consents            enable row level security;
alter table phone_verifications enable row level security;
alter table care_plans          enable row level security;
alter table deliveries          enable row level security;
alter table inbound_messages    enable row level security;
alter table reminders           enable row level security;
alter table audit_log           enable row level security;

-- No policies on purpose. Only the service_role key can touch these tables.
