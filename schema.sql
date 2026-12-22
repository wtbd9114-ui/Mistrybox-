-- Run this file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  address text,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);
create table if not exists public.boxes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  price numeric(10,2) not null check(price > 0),
  ticket_limit integer not null default 50 check(ticket_limit > 0),
  status text not null default 'draft' check(status in ('draft','live','closed')),
  created_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default ('MB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  box_id uuid references public.boxes(id) on delete set null,
  amount numeric(10,2) not null check(amount > 0),
  payment_method text check(payment_method in ('bKash','Nagad')),
  transaction_id text,
  status text not null default 'pending_verification' check(status in ('pending_verification','paid','rejected','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.site_settings (
  id integer primary key default 1 check(id=1),
  bkash_number text not null default '',
  nagad_number text not null default '',
  website_notice text not null default 'অর্ডারের আগে বিবরণ পড়ুন।',
  updated_at timestamptz not null default now()
);
insert into public.site_settings(id) values(1) on conflict(id) do nothing;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,full_name,phone,address)
 values(new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone', new.raw_user_meta_data->>'address');
 return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.boxes enable row level security;
alter table public.orders enable row level security;
alter table public.site_settings enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin');
$$;

drop policy if exists "Profiles readable by owner or admin" on public.profiles;
create policy "Profiles readable by owner or admin" on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists "Customers update own profile" on public.profiles;
create policy "Customers update own profile" on public.profiles for update to authenticated using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());

drop policy if exists "Live boxes public, admin all" on public.boxes;
create policy "Live boxes public, admin all" on public.boxes for select using(status='live' or public.is_admin());
drop policy if exists "Admin manages boxes" on public.boxes;
create policy "Admin manages boxes" on public.boxes for all to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists "Customer sees own orders, admin sees all" on public.orders;
create policy "Customer sees own orders, admin sees all" on public.orders for select to authenticated using(customer_id=auth.uid() or public.is_admin());
drop policy if exists "Customer creates own order" on public.orders;
create policy "Customer creates own order" on public.orders for insert to authenticated with check(customer_id=auth.uid() and status='pending_verification');
drop policy if exists "Admin updates orders" on public.orders;
create policy "Admin updates orders" on public.orders for update to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists "Settings public read" on public.site_settings;
create policy "Settings public read" on public.site_settings for select using(true);
drop policy if exists "Admin updates settings" on public.site_settings;
create policy "Admin updates settings" on public.site_settings for all to authenticated using(public.is_admin()) with check(public.is_admin());

-- After creating your own account, promote it to admin using its auth user UUID:
-- update public.profiles set role='admin' where id='PASTE-YOUR-USER-UUID-HERE';
