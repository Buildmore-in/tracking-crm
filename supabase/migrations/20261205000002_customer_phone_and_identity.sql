-- Add customer_phone to visitor_profiles for verified Firebase phone resolution
alter table public.visitor_profiles
  add column if not exists customer_phone text;

create index if not exists idx_visitor_profiles_customer_phone
  on public.visitor_profiles (customer_phone)
  where customer_phone is not null;
