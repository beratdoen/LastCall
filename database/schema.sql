-- LAST CALL v4.0 – Vollständiges PostgreSQL-Schema
-- Kompatibel mit Neon PostgreSQL (Netlify) und eigenem 24/7-PostgreSQL-Server (Docker/VPS)
-- Kann jederzeit gefahrlos erneut ausgeführt werden (idempotent).

create extension if not exists pgcrypto;

create table if not exists schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer', 'studio', 'admin')),
  email_verified boolean not null default false,
  verify_token_hash text,
  verify_token_expires timestamptz,
  reset_token_hash text,
  reset_token_expires timestamptz,
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists studios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references users(id) on delete cascade,
  slug text unique,
  studio_name text not null,
  branch text not null default 'Beauty' check (branch in ('Beauty', 'Wellness', 'Gastronomie', 'Services')),
  category text not null default 'Nägel',
  city text not null default '',
  postal_code text not null default '',
  address text not null default '',
  phone text not null default '',
  instagram text not null default '',
  website text not null default '',
  opening_hours text not null default '',
  description text not null default '',
  cancellation_hours integer not null default 2 check (cancellation_hours >= 0 and cancellation_hours <= 72),
  is_verified boolean not null default false,
  status text not null default 'active' check (status in ('pending', 'active', 'suspended')),
  rating_avg numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  contract_accepted_at timestamptz,
  contract_version text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table studios
  add column if not exists contract_accepted_at timestamptz,
  add column if not exists contract_version text not null default '';

create table if not exists studio_services (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references studios(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  category text not null default 'Nägel',
  title text not null,
  description text not null default '',
  duration_min integer not null default 60 check (duration_min >= 10 and duration_min <= 480),
  regular_price numeric(10,2) not null check (regular_price >= 1),
  suggested_last_minute_price numeric(10,2) not null check (suggested_last_minute_price >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists deals (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references studios(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  branch text not null default 'Beauty',
  category text not null,
  title text not null,
  description text not null default '',
  appointment_time timestamptz not null,
  duration_min integer not null check (duration_min >= 10 and duration_min <= 480),
  old_price numeric(10,2) not null check (old_price >= 0),
  new_price numeric(10,2) not null check (new_price >= 0),
  is_last_minute boolean not null default false,
  status text not null default 'frei' check (status in ('frei', 'gebucht', 'erledigt', 'storniert', 'abgelaufen')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique,
  deal_id uuid not null references deals(id) on delete restrict,
  studio_id uuid not null references studios(id) on delete restrict,
  customer_id uuid not null references users(id) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null default '',
  customer_note text not null default '',
  price_eur numeric(10,2) not null check (price_eur >= 0),
  commission_rate numeric(5,2) not null check (commission_rate >= 0),
  commission_eur numeric(10,2) not null check (commission_eur >= 0),
  booking_type text not null check (booking_type in ('Standard', 'Neukunde', 'Last-Minute')),
  status text not null default 'gebucht'
    check (status in ('gebucht', 'erledigt', 'nicht_erschienen', 'storniert')),
  canceled_at timestamptz,
  cancel_reason text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists favorites (
  user_id uuid not null references users(id) on delete cascade,
  deal_id uuid not null references deals(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, deal_id)
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id) on delete cascade,
  studio_id uuid not null references studios(id) on delete cascade,
  customer_id uuid not null references users(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id bigserial primary key,
  actor_id uuid references users(id) on delete set null,
  action text not null,
  entity_type text not null default '',
  entity_id text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists users_email_idx on users (lower(email));
create index if not exists studios_city_status_idx on studios (status, lower(city));
create index if not exists studio_services_studio_idx on studio_services (studio_id, is_active);
create index if not exists deals_public_idx on deals (status, appointment_time);
create index if not exists deals_studio_idx on deals (studio_id, appointment_time);
create index if not exists deals_category_idx on deals (category, status);
create index if not exists bookings_customer_idx on bookings (customer_id, created_at desc);
create index if not exists bookings_studio_idx on bookings (studio_id, created_at desc);
create index if not exists bookings_studio_customer_idx on bookings (studio_id, customer_id, status);
create index if not exists reviews_studio_idx on reviews (studio_id, created_at desc);
create index if not exists audit_logs_created_idx on audit_logs (created_at desc);

insert into schema_migrations (version)
values ('001_initial_schema'), ('002_services_and_partner_contract')
on conflict (version) do nothing;
