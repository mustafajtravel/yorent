-- YoRent: automatically derive booking status from pickup and return dates.
-- Existing completed/cancelled bookings remain manually controlled.

alter table public.bookings
  add column if not exists status_manual_override boolean not null default false;

update public.bookings
set status_manual_override = true
where status in ('completed', 'cancelled')
  and status_manual_override = false;
