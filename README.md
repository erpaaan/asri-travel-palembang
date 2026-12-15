This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Supabase admin access

The application role is stored in `public.users.role`. Public visitors can read armadas and schedules; server actions allow fleet and schedule changes only after validating an admin account from `users`.

For the existing database, run migrations `202612140004_users_role_admin_writes.sql` through `202612140009_reuse_completed_trip_schedule.sql` in order in Supabase SQL Editor. Migration 008 stores completed-trip snapshots in `trip_history`, links the existing booking rows to those snapshots, then resets the same operational schedule row to `Menunggu Penjadwalan` with no assigned driver. Reactivating an older archived trip also updates its existing schedule row; it does not create another row in `schedules`. Migration 009 lets an admin reuse the latest completed trip with only a new departure date/time and a different driver; route, fleet, fare, and capacity are retained, and the trip snapshot remains unchanged. Copy the Supabase secret/service-role key from **Project Settings → API Keys** into `.env.local` as `SUPABASE_SERVICE_ROLE_KEY`; keep it server-only and never use a `NEXT_PUBLIC_` prefix or share it.

Sign in using the existing username/phone and password. The server rechecks the account's current `users.role` before permitting admin or driver status changes. Admins can assign or replace a driver from Manifes Digital; the selected account is verified as a driver on the server. Assign each schedule to its driver before departure. Driver trip transitions update the schedule, fleet, and passenger statuses atomically; completed trip snapshots are stored in `trip_history` and linked booking rows retain their historical status, while the same operational schedule row is reset for reuse. Admins can reuse the latest completed trip from the dedicated archive page; owners can view the archive there as well. Admin manual bookings use the same seat map as customer bookings, load occupied seats when a schedule is selected, and recheck availability before saving. The database rejects new bookings for trips underway, completed, or awaiting rescheduling. The customer portal refreshes availability every 10 seconds.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
