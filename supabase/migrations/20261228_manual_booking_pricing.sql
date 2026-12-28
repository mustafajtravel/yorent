-- YoRent: allow flexible rates per reservation.
-- Run once in Supabase SQL Editor before deploying this feature.

alter table public.vehicles
  alter column daily_rate drop not null;

alter table public.bookings
  add column if not exists pricing_type text not null default 'total',
  add column if not exists daily_rate numeric(12,2),
  add column if not exists rental_days integer;

alter table public.bookings
  drop constraint if exists bookings_pricing_type_check;

alter table public.bookings
  add constraint bookings_pricing_type_check
    check (pricing_type in ('daily', 'total'));

alter table public.bookings
  drop constraint if exists bookings_daily_rate_check;

alter table public.bookings
  add constraint bookings_daily_rate_check
    check (daily_rate is null or daily_rate > 0);

alter table public.bookings
  drop constraint if exists bookings_rental_days_check;

alter table public.bookings
  add constraint bookings_rental_days_check
    check (rental_days is null or rental_days > 0);
