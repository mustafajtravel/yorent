# YoRent Manager

A private internal rental-fleet management app built with Next.js and Supabase.

## Included in this first version

- Private email/password sign-in using Supabase Auth.
- Dashboard with collected payments, recorded expenses, net difference, booking activity and fleet overview.
- Vehicle register: brand, model, year, registration plate, daily rate and status.
- Customer register: name, phone and email.
- Booking register with automatic day-rate calculation and database-level date-overlap protection per vehicle.
- Booking status updates: reserved, in use, completed and cancelled.
- Payment register connected to a booking.
- Expense register, optionally connected to a vehicle.
- Euro currency display.

## Requirements

- Node.js 18.17 or newer
- A Supabase project
- A Vercel account for hosting (optional while developing locally)

## 1. Set up Supabase

1. Create a new Supabase project, for example `yorent-manager`, in a European region.
2. Open **SQL Editor** in the Supabase dashboard.
3. Open `supabase/schema.sql` from this project, copy the full contents and run it.
4. In **Project Settings → API**, copy the Project URL and the `anon` / publishable key.
5. In **Authentication → Users**, create the administrator user with the intended email and a strong password. Public sign-up is not needed for this internal app; keep it disabled if the project is dedicated to YoRent.

The tables use Row Level Security. Only signed-in users with the `authenticated` role can read or change operational records. The schema does not expose the service-role key to the browser.

## 2. Run locally

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local` and add the Supabase values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Then run:

```bash
npm run dev
```

Open http://localhost:3000 and sign in using the administrator user created in Supabase.

## 3. Deploy to Vercel

1. Create a new private GitHub repository named `yorent-manager` and upload this project.
2. Import the repository in Vercel.
3. Add these environment variables in Vercel → Project Settings → Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy. Redeploy after changing environment variables.

## Important business rules in the initial schema

- A vehicle cannot have overlapping non-cancelled bookings. The return date is treated as the end boundary, so a new rental can start on the same date the previous rental ends.
- Payments are recorded separately and linked to a booking. Dashboard income means cash collected, not the full value of bookings.
- Dashboard net difference is collected payments minus recorded expenses. It is an operational cash view, not a tax/accounting statement.
- Booking totals and payments are stored independently. The first version does not yet calculate VAT, deposits held outside a booking, refunds, late-return fees or vehicle depreciation.

## Recommended next additions

1. Vehicle documents and expiry reminders (insurance, registration, technical inspection).
2. Rental contracts and handover/return checklists with odometer and fuel level.
3. Booking balance report (total booking value minus linked payments).
4. Monthly / annual finance reports and CSV export.
5. Staff roles and a proper audit log before multiple employees use the system.

## Security note

Use a strong administrator password and keep the Supabase service-role key private. Never add a service-role key to a `NEXT_PUBLIC_` environment variable or browser code. The initial access policy gives every authenticated user in this Supabase project the same access, so use this project only for authorized YoRent staff until role-based access is implemented.
YoRent Manager - Initial deployment setup
