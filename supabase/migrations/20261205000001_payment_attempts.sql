-- Verified Payment Lifecycle Tracking (Razorpay & BuildMore Backend Webhooks)
-- Stores individual payment attempts separately from final orders so retries,
-- failures, pending states, cancellations, and refunds are tracked idempotently.

create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  attempt_id text not null unique,
  external_order_id text not null,
  transaction_id text,
  provider text not null default 'razorpay',
  payment_status text not null check (
    payment_status in (
      'initiated',
      'pending',
      'successful',
      'failed',
      'cancelled',
      'refunded',
      'partially_refunded'
    )
  ),
  order_lifecycle_status text not null default 'order_created' check (
    order_lifecycle_status in (
      'order_created',
      'payment_initiated',
      'payment_successful',
      'order_accepted',
      'order_delivered',
      'cancelled'
    )
  ),
  payment_method text,
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  refunded_amount numeric(14, 2) not null default 0 check (refunded_amount >= 0),
  currency text not null default 'INR',
  customer_id text,
  visitor_id text references public.visitor_profiles(visitor_id) on delete set null,
  session_id text references public.visitor_sessions(session_id) on delete set null,
  failure_reason text,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_attempts_order_id on public.payment_attempts (external_order_id);
create index if not exists idx_payment_attempts_transaction_id on public.payment_attempts (transaction_id);
create index if not exists idx_payment_attempts_status on public.payment_attempts (payment_status);
create index if not exists idx_payment_attempts_verified_at on public.payment_attempts (verified_at desc);
create index if not exists idx_payment_attempts_visitor_id on public.payment_attempts (visitor_id);
create index if not exists idx_payment_attempts_session_id on public.payment_attempts (session_id);

alter table public.payment_attempts enable row level security;

create policy "CRM admins can read payment attempts"
  on public.payment_attempts
  for select
  to authenticated
  using (public.is_crm_admin());

drop trigger if exists trg_payment_attempts_updated_at on public.payment_attempts;
create trigger trg_payment_attempts_updated_at
  before update on public.payment_attempts
  for each row
  execute function public.set_updated_at();

grant all privileges on public.payment_attempts to service_role;
grant select on public.payment_attempts to authenticated;
revoke all on public.payment_attempts from anon;

alter publication supabase_realtime add table public.payment_attempts;
