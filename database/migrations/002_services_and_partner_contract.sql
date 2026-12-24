-- LAST CALL v4.0 – Erweiterung: Studio-Leistungskatalog & Partnervertrag-Nachweis
-- Idempotent: kann sicher auf bestehenden Neon- oder 24/7-PostgreSQL-Datenbanken ausgeführt werden.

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

create index if not exists studio_services_studio_idx on studio_services (studio_id, is_active);
