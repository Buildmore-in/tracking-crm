# API Reference

## Phase 0 Endpoints

### `GET /api/health`
Returns service health and configuration status (non-sensitive booleans only).

Example response:
```json
{
  "status": "ok",
  "service": "buildmore-behaviour-crm",
  "timestamp": "2026-12-04T07:20:00.000Z",
  "supabaseConfigured": false,
  "firebaseConfigured": false
}
```

## Planned Phase 1 Endpoints
- `POST /api/events` — Batch event ingestion with `event_id` deduplication
- `POST /api/sessions` — Create or update visitor session
- `POST /api/carts` — Upsert cart snapshot
- `POST /api/checkout` — Update checkout funnel step & status
- `POST /api/identity` — Verify Firebase ID token and link visitor profile
- `POST /api/orders/sync` — Verified backend order synchronization
- `GET /api/analytics/summary` — Authenticated admin analytics queries
