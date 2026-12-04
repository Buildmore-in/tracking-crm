# System Architecture

## Components

1. **BuildMore.in (Existing Storefront)**
   - React + TypeScript + Vite + Firebase Auth / Firestore / Storage.
   - Remains completely independent from the CRM.
   - Integrates `@buildmore/behaviour-sdk` via non-blocking, fail-safe calls.

2. **Behaviour Tracking SDK (`sdk/`)**
   - Written in TypeScript and compiled into a lightweight browser bundle (`public/tracker.js`).
   - Generates anonymous `visitor_id`, `session_id`, and `event_id` (for deduplication).
   - Respects consent preferences and strips sensitive form fields.

3. **CRM Backend API (`src/app/api/`)**
   - Next.js Route Handlers running on the Node.js runtime.
   - Validates all payloads with Zod schemas.
   - Verifies Firebase ID tokens server-side via `firebase-admin` before linking customer identities.
   - Uses `SUPABASE_SERVICE_ROLE_KEY` exclusively on the server.

4. **Database & Realtime (`supabase/`)**
   - Supabase PostgreSQL with strict Row Level Security (RLS).
   - Public users cannot read behaviour events.
   - Authenticated CRM administrators receive live updates over Supabase Realtime.

5. **CRM Dashboard (`src/app/(crm)/`)**
   - Protected by Supabase Auth.
   - Provides live visitor monitoring, journey timelines, cart & checkout funnels, product/campaign analytics, and admin settings.
