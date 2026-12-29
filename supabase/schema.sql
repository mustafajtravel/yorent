-- YoRent Manager database schema
-- Run this entire file in Supabase Dashboard > SQL Editor.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  year integer check (year is null or year between 1950 and 2100),
  plate text not null unique,
  daily_rate numeric(12,2) check (daily_rate is null or daily_rate >= 0),
  status text not null default 'active' check (status in ('active','maintenance','inactive')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email text,
  document_number text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  pickup_date date not null,
  return_date date not null,
  pricing_type text not null default 'total' check (pricing_type in ('daily','total')),
  daily_rate numeric(12,2) check (daily_rate is null or daily_rate > 0),
  rental_days integer check (rental_days is null or rental_days > 0),
  total_price numeric(12,2) not null check (total_price >= 0),
  status text not null default 'reserved' check (status in ('reserved','active','completed','cancelled')),
  status_manual_override boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_valid_dates check (return_date > pickup_date),
  constraint bookings_vehicle_dates_no_overlap
    exclude using gist (
      vehicle_id with =,
      daterange(pickup_date, return_date, '[)') with &&
    ) where (status <> 'cancelled')
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'Cash' check (payment_method in ('Cash','Bankë','Kartë','Tjetër')),
  payment_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles(id) on delete set null,
  category text not null,
  description text,
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_vehicle_dates_idx on public.bookings(vehicle_id, pickup_date, return_date);
create index if not exists bookings_customer_idx on public.bookings(customer_id);
create index if not exists payments_booking_idx on public.payments(booking_id);
create index if not exists payments_date_idx on public.payments(payment_date);
create index if not exists expenses_vehicle_idx on public.expenses(vehicle_id);
create index if not exists expenses_date_idx on public.expenses(expense_date);

-- Keep updated_at current on editable records.
drop trigger if exists vehicles_set_updated_at on public.vehicles;
create trigger vehicles_set_updated_at before update on public.vehicles
for each row execute function public.set_updated_at();

drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at before update on public.customers
for each row execute function public.set_updated_at();

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at before update on public.bookings
for each row execute function public.set_updated_at();

drop trigger if exists expenses_set_updated_at on public.expenses;
create trigger expenses_set_updated_at before update on public.expenses
for each row execute function public.set_updated_at();

-- The app is private: authenticated staff can access the operational data.
-- Do not enable public/anonymous access for these tables.
alter table public.vehicles enable row level security;
alter table public.customers enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Authenticated staff can manage vehicles" on public.vehicles;
create policy "Authenticated staff can manage vehicles" on public.vehicles
for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated staff can manage customers" on public.customers;
create policy "Authenticated staff can manage customers" on public.customers
for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated staff can manage bookings" on public.bookings;
create policy "Authenticated staff can manage bookings" on public.bookings
for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated staff can manage payments" on public.payments;
create policy "Authenticated staff can manage payments" on public.payments
for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated staff can manage expenses" on public.expenses;
create policy "Authenticated staff can manage expenses" on public.expenses
for all to authenticated using (true) with check (true);

-- Optional starter sample data: keep commented until you are ready to enter real cars.
-- insert into public.vehicles (brand, model, year, plate, daily_rate)
-- values ('Volkswagen', 'Passat', 2015, 'AA 000 AA', 35.00);

-- Explicit table grants for the authenticated browser client; RLS still controls row access.
grant select, insert, update, delete on table
  public.vehicles, public.customers, public.bookings, public.payments, public.expenses
  to authenticated;
