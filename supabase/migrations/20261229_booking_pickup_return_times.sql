-- YoRent: support exact pickup/return times and calculate rental days in 24-hour blocks.
alter table public.bookings
  add column if not exists pickup_time time without time zone not null default '10:00',
  add column if not exists return_time time without time zone not null default '10:00';

-- Replace date-only overlap protection with timestamp-based overlap protection.
alter table public.bookings drop constraint if exists bookings_vehicle_dates_no_overlap;
alter table public.bookings
  add constraint bookings_vehicle_dates_no_overlap
  exclude using gist (
    vehicle_id with =,
    tsrange(pickup_date + pickup_time, return_date + return_time, '[)') with &&
  ) where (status <> 'cancelled');

-- Ensure return timestamp is later than pickup timestamp.
alter table public.bookings drop constraint if exists bookings_valid_dates;
alter table public.bookings
  add constraint bookings_valid_dates
  check ((return_date + return_time) > (pickup_date + pickup_time));

-- Recalculate stored rental days for existing reservations using the default 10:00 times.
update public.bookings
set rental_days = greatest(1, ceil(extract(epoch from ((return_date + return_time) - (pickup_date + pickup_time))) / 86400)::integer);
