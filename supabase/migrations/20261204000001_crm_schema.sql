-- Phase 1: Complete BuildMore Customer Behaviour CRM Schema, Indexes, Constraints, and RLS

-- 1. CRM Admins allowlist (paired with Supabase Auth)
create table if not exists public.crm_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'admin' check (role in ('admin', 'super_admin')),
  created_at timestamptz not null default now()
);

alter table public.crm_admins enable row level security;

create or replace function public.is_crm_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.crm_admins
    where user_id = auth.uid()
  )
  or coalesce((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'super_admin'), false);
$$;

create policy "CRM admins can view admin list"
  on public.crm_admins
  for select
  to authenticated
  using (public.is_crm_admin());

-- 2. CRM Settings
create table if not exists public.crm_settings (
  id text primary key default 'default',
  website_id text not null default 'buildmore',
  tracking_api_url text not null default '',
  allowed_origins text[] not null default array['http://localhost:5173', 'https://buildmore.in', 'https://www.buildmore.in'],
  tracking_enabled boolean not null default true,
  require_consent boolean not null default true,
  mask_sensitive_inputs boolean not null default true,
  cart_abandonment_window_minutes integer not null default 30 check (cart_abandonment_window_minutes between 5 and 1440),
  data_retention_days integer not null default 365 check (data_retention_days between 30 and 3650),
  updated_at timestamptz not null default now()
);

alter table public.crm_settings enable row level security;

create policy "CRM admins can manage settings"
  on public.crm_settings
  for all
  to authenticated
  using (public.is_crm_admin())
  with check (public.is_crm_admin());

insert into public.crm_settings (id) values ('default') on conflict (id) do nothing;

-- 3. Visitor Profiles
create table if not exists public.visitor_profiles (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null unique,
  firebase_uid text unique,
  customer_name text,
  customer_email text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  total_sessions integer not null default 0 check (total_sessions >= 0),
  total_orders integer not null default 0 check (total_orders >= 0),
  total_revenue numeric(14, 2) not null default 0 check (total_revenue >= 0),
  consent_status text not null default 'pending' check (consent_status in ('granted', 'denied', 'pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_visitor_profiles_firebase_uid on public.visitor_profiles (firebase_uid);
create index if not exists idx_visitor_profiles_last_seen on public.visitor_profiles (last_seen_at desc);

alter table public.visitor_profiles enable row level security;

create policy "CRM admins can read visitor profiles"
  on public.visitor_profiles
  for select
  to authenticated
  using (public.is_crm_admin());

-- 4. Visitor Sessions
create table if not exists public.visitor_sessions (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null unique,
  customer_id text,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz,
  entry_page text,
  exit_page text,
  current_page text,
  current_activity text,
  referrer text,
  source text,
  medium text,
  campaign text,
  device_type text,
  browser text,
  operating_system text,
  consent_status text not null default 'pending' check (consent_status in ('granted', 'denied', 'pending')),
  created_at timestamptz not null default now()
);

create index if not exists idx_visitor_sessions_visitor_id on public.visitor_sessions (visitor_id);
create index if not exists idx_visitor_sessions_customer_id on public.visitor_sessions (customer_id);
create index if not exists idx_visitor_sessions_last_activity on public.visitor_sessions (last_activity_at desc);
create index if not exists idx_visitor_sessions_started_at on public.visitor_sessions (started_at desc);
create index if not exists idx_visitor_sessions_source_campaign on public.visitor_sessions (source, campaign);

alter table public.visitor_sessions enable row level security;

create policy "CRM admins can read visitor sessions"
  on public.visitor_sessions
  for select
  to authenticated
  using (public.is_crm_admin());

-- 5. Behaviour Events
create table if not exists public.behaviour_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null references public.visitor_sessions(session_id) on delete cascade,
  customer_id text,
  event_name text not null,
  page_url text,
  page_title text,
  previous_page text,
  product_id text,
  product_name text,
  category text,
  brand text,
  quantity integer check (quantity is null or quantity >= 0),
  value numeric(14, 2) check (value is null or value >= 0),
  currency text not null default 'INR',
  event_properties jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index if not exists idx_behaviour_events_visitor_id on public.behaviour_events (visitor_id);
create index if not exists idx_behaviour_events_session_id on public.behaviour_events (session_id, occurred_at asc);
create index if not exists idx_behaviour_events_customer_id on public.behaviour_events (customer_id);
create index if not exists idx_behaviour_events_event_name on public.behaviour_events (event_name);
create index if not exists idx_behaviour_events_occurred_at on public.behaviour_events (occurred_at desc);
create index if not exists idx_behaviour_events_product_id on public.behaviour_events (product_id);

alter table public.behaviour_events enable row level security;

create policy "CRM admins can read behaviour events"
  on public.behaviour_events
  for select
  to authenticated
  using (public.is_crm_admin());

-- 6. Cart Snapshots
create table if not exists public.cart_snapshots (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null references public.visitor_sessions(session_id) on delete cascade,
  customer_id text,
  cart_id text not null unique,
  items jsonb not null default '[]'::jsonb,
  item_count integer not null default 0 check (item_count >= 0),
  cart_value numeric(14, 2) not null default 0 check (cart_value >= 0),
  currency text not null default 'INR',
  status text not null default 'active' check (status in ('active', 'abandoned', 'converted', 'cleared')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_cart_snapshots_visitor_id on public.cart_snapshots (visitor_id);
create index if not exists idx_cart_snapshots_session_id on public.cart_snapshots (session_id);
create index if not exists idx_cart_snapshots_updated_at on public.cart_snapshots (updated_at desc);
create index if not exists idx_cart_snapshots_status on public.cart_snapshots (status);

alter table public.cart_snapshots enable row level security;

create policy "CRM admins can read cart snapshots"
  on public.cart_snapshots
  for select
  to authenticated
  using (public.is_crm_admin());

-- 7. Checkout Sessions
create table if not exists public.checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null references public.visitor_sessions(session_id) on delete cascade,
  customer_id text,
  cart_id text not null unique,
  checkout_step text not null default 'started',
  checkout_status text not null default 'in_progress' check (checkout_status in ('in_progress', 'payment_attempted', 'payment_failed', 'completed', 'abandoned')),
  cart_value numeric(14, 2) not null default 0 check (cart_value >= 0),
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  completed_at timestamptz,
  order_id text
);

create index if not exists idx_checkout_sessions_visitor_id on public.checkout_sessions (visitor_id);
create index if not exists idx_checkout_sessions_session_id on public.checkout_sessions (session_id);
create index if not exists idx_checkout_sessions_status on public.checkout_sessions (checkout_status);
create index if not exists idx_checkout_sessions_last_activity on public.checkout_sessions (last_activity_at desc);

alter table public.checkout_sessions enable row level security;

create policy "CRM admins can read checkout sessions"
  on public.checkout_sessions
  for select
  to authenticated
  using (public.is_crm_admin());

-- 8. Customer Journeys
create table if not exists public.customer_journeys (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null unique references public.visitor_sessions(session_id) on delete cascade,
  customer_id text,
  journey_status text not null default 'browsing' check (journey_status in ('browsing', 'cart_active', 'checkout_started', 'purchased', 'abandoned')),
  entry_page text,
  exit_page text,
  total_events integer not null default 0 check (total_events >= 0),
  session_duration integer not null default 0 check (session_duration >= 0),
  converted boolean not null default false,
  order_id text,
  revenue numeric(14, 2) not null default 0 check (revenue >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_journeys_visitor_id on public.customer_journeys (visitor_id);
create index if not exists idx_customer_journeys_status on public.customer_journeys (journey_status);
create index if not exists idx_customer_journeys_created_at on public.customer_journeys (created_at desc);

alter table public.customer_journeys enable row level security;

create policy "CRM admins can read customer journeys"
  on public.customer_journeys
  for select
  to authenticated
  using (public.is_crm_admin());

-- 9. Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  external_order_id text not null unique,
  customer_id text,
  visitor_id text references public.visitor_profiles(visitor_id) on delete set null,
  session_id text references public.visitor_sessions(session_id) on delete set null,
  order_value numeric(14, 2) not null default 0 check (order_value >= 0),
  currency text not null default 'INR',
  payment_status text not null default 'paid',
  order_status text not null default 'confirmed',
  products jsonb not null default '[]'::jsonb,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_visitor_id on public.orders (visitor_id);
create index if not exists idx_orders_session_id on public.orders (session_id);
create index if not exists idx_orders_customer_id on public.orders (customer_id);
create index if not exists idx_orders_confirmed_at on public.orders (confirmed_at desc);

alter table public.orders enable row level security;

create policy "CRM admins can read orders"
  on public.orders
  for select
  to authenticated
  using (public.is_crm_admin());

-- 10. Session Replay & Heatmap Events (Phase 9)
create table if not exists public.session_replay_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitor_profiles(visitor_id) on delete cascade,
  session_id text not null references public.visitor_sessions(session_id) on delete cascade,
  event_type text not null check (event_type in ('dom_snapshot', 'click', 'scroll', 'navigation', 'input_masked')),
  page_url text not null,
  x numeric(8, 2),
  y numeric(8, 2),
  viewport_width integer,
  viewport_height integer,
  scroll_depth integer check (scroll_depth is null or (scroll_depth >= 0 and scroll_depth <= 100)),
  target_selector text,
  payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists idx_replay_session_occurred on public.session_replay_events (session_id, occurred_at asc);
create index if not exists idx_replay_page_type on public.session_replay_events (page_url, event_type);

alter table public.session_replay_events enable row level security;

create policy "CRM admins can read session replay events"
  on public.session_replay_events
  for select
  to authenticated
  using (public.is_crm_admin());

-- Enable Realtime on live operational tables
alter publication supabase_realtime add table public.visitor_sessions;
alter publication supabase_realtime add table public.behaviour_events;
alter publication supabase_realtime add table public.cart_snapshots;
alter publication supabase_realtime add table public.checkout_sessions;
alter publication supabase_realtime add table public.orders;
