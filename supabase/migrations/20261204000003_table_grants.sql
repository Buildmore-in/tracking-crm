-- Grant table permissions for service_role (server-side APIs) and authenticated (RLS-gated CRM admins).
-- Public/anon role has no direct table access.

grant usage on schema public to authenticated, service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on public.crm_admins to authenticated;
grant select, insert, update, delete on public.crm_settings to authenticated;
grant select on public.visitor_profiles to authenticated;
grant select on public.visitor_sessions to authenticated;
grant select on public.behaviour_events to authenticated;
grant select on public.cart_snapshots to authenticated;
grant select on public.checkout_sessions to authenticated;
grant select on public.customer_journeys to authenticated;
grant select on public.orders to authenticated;
grant select on public.session_replay_events to authenticated;

grant execute on function public.is_crm_admin() to authenticated;

revoke all on all tables in schema public from anon;
