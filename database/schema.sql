create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key,
  full_name text not null default '',
  email text not null,
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer', 'studio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists studios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references profiles(id) on delete cascade,
  studio_name text not null,
  category text not null default 'Nägel',
  city text not null default '',
  address text not null default '',
  phone text not null default '',
  instagram text not null default '',
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists deals (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references studios(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  category text not null,
  title text not null,
  description text not null default '',
  appointment_time timestamptz not null,
  duration_min integer not null check (duration_min > 0),
  old_price numeric(10,2) not null check (old_price >= 0),
  new_price numeric(10,2) not null check (new_price >= 0),
  is_last_minute boolean not null default false,
  status text not null default 'frei' check (status in ('frei', 'gebucht', 'erledigt', 'storniert')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references deals(id),
  studio_id uuid not null references studios(id),
  customer_id uuid not null references profiles(id),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null default '',
  price_eur numeric(10,2) not null,
  commission_rate numeric(5,2) not null,
  commission_eur numeric(10,2) not null,
  booking_type text not null,
  status text not null default 'gebucht'
    check (status in ('gebucht', 'erledigt', 'nicht_erschienen', 'storniert')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deals_status_time_idx on deals(status, appointment_time);
create index if not exists deals_studio_idx on deals(studio_id);
create index if not exists bookings_customer_idx on bookings(customer_id);
create index if not exists bookings_studio_idx on bookings(studio_id);
