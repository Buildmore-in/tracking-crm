# BuildMore Customer Behaviour CRM

Production-ready customer behaviour tracking, journey visualization, cart & checkout abandonment monitoring, and near real-time analytics CRM for **BuildMore.in**.

## Architecture Overview

```text
BuildMore.in (React + Vite + Firebase)
  └─> @buildmore/behaviour-sdk
        └─> Next.js Tracking API (Zod + Rate Limit + CORS)
              └─> Supabase PostgreSQL (RLS + Deduplication)
                    └─> Supabase Realtime
                          └─> BuildMore CRM Dashboard (Next.js App Router)
```

- **Independent from BuildMore.in**: Tracking failures or CRM downtime never block browsing, cart operations, checkout, or payments.
- **Privacy-Safe**: No passwords, OTPs, card numbers, CVVs, or full addresses are collected.

## Tech Stack

- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Recharts, Lucide Icons
- **Backend**: Next.js Route Handlers (Node.js runtime), Zod validation, Firebase Admin SDK
- **Database & Realtime**: Supabase PostgreSQL, Supabase Auth, Supabase Realtime, Row Level Security
- **Tracking SDK**: `@buildmore/behaviour-sdk` (TypeScript, standalone browser bundle)
- **Deployment**: Vercel + Supabase + Private GitHub Repository

## Local Development

1. Copy `.env.example` to `.env.local` and fill in your Supabase and Firebase credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Verify types, linting, and production build:
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```

## Documentation

- [Architecture](docs/architecture.md)
- [SDK Installation](docs/sdk-installation.md)
- [API Reference](docs/api-reference.md)
- [Deployment Guide](docs/deployment.md)
