# Deployment Guide

## Repositories & Hosting

- **GitHub**: Host this CRM in a dedicated private repository, separate from the `BuildMore.in` storefront repository.
- **Vercel**: Connect the private GitHub repository to Vercel (use a Vercel plan suitable for commercial use).
- **Supabase**: Provision a hosted Supabase project and apply migrations from `supabase/migrations/`.

## Required Environment Variables

Configure all variables from `.env.example` in Vercel Project Settings -> Environment Variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (Server-only, encrypted)
- `NEXT_PUBLIC_CRM_SITE_ID`
- `NEXT_PUBLIC_APP_URL` (Set to your assigned Vercel deployment URL)
- `ALLOWED_ORIGINS`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`
- `ORDER_SYNC_WEBHOOK_SECRET`
- `CART_ABANDONMENT_WINDOW_MINUTES`
- `DATA_RETENTION_DAYS`

Never commit `.env.local` or secrets to GitHub.
