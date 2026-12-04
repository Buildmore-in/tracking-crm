-- Phase 0: Initialize required PostgreSQL extensions.
-- Phase 1 will add all CRM tables, indexes, foreign keys, constraints, and RLS policies.

create extension if not exists "pgcrypto";
