-- Phase 10 / DB Hardening: Additional analytics indexes and updated_at triggers

create index if not exists idx_orders_order_status on public.orders (order_status);
create index if not exists idx_orders_payment_status on public.orders (payment_status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_crm_settings_updated_at on public.crm_settings;
create trigger trg_crm_settings_updated_at
  before update on public.crm_settings
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_visitor_profiles_updated_at on public.visitor_profiles;
create trigger trg_visitor_profiles_updated_at
  before update on public.visitor_profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_cart_snapshots_updated_at on public.cart_snapshots;
create trigger trg_cart_snapshots_updated_at
  before update on public.cart_snapshots
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_customer_journeys_updated_at on public.customer_journeys;
create trigger trg_customer_journeys_updated_at
  before update on public.customer_journeys
  for each row
  execute function public.set_updated_at();
