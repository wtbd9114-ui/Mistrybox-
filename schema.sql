-- MysteryBox Store schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', phone text not null default '', address text not null default '',
 role text not null default 'customer' check(role in ('customer','admin')),
 created_at timestamptz not null default now()
);

create table if not exists public.mystery_boxes (
 id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
 price integer not null check(price > 0), stock integer not null default 0 check(stock >= 0),
 image_url text not null default '', is_active boolean not null default false,
 announcement_at timestamptz, created_at timestamptz not null default now()
);

create table if not exists public.serial_pool (
 id integer primary key check(id between 1 and 100), serial text not null unique,
 box_id uuid references public.mystery_boxes(id) on delete set null,
 is_enabled boolean not null default false,
 created_at timestamptz not null default now()
);

create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 box_id uuid not null references public.mystery_boxes(id), amount integer not null check(amount > 0),
 status text not null default 'pending_payment' check(status in ('pending_payment','pending_verification','paid','rejected','cancelled')),
 full_name text not null, phone text not null, delivery_address text not null,
 payment_method text check(payment_method in ('bKash','Nagad')),
 sender_number text, transaction_id text, payment_note text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.issued_tickets (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.orders(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 box_id uuid not null references public.mystery_boxes(id), serial_id integer not null unique references public.serial_pool(id),
 issued_at timestamptz not null default now()
);

create table if not exists public.announcements (
 id uuid primary key default gen_random_uuid(), box_id uuid references public.mystery_boxes(id) on delete set null,
 winning_serial text not null, announcement_at timestamptz not null,
 message text not null default '', is_published boolean not null default false,
 created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
 id integer primary key default 1 check(id=1), bkash_number text not null default '', nagad_number text not null default '',
 site_notice text not null default 'অর্ডারের আগে Mystery Box-এর বিবরণ ও শর্তাবলি পড়ুন।',
 updated_at timestamptz not null default now()
);
insert into public.site_settings(id) values(1) on conflict(id) do nothing;

-- Seed exactly 100 stable serial numbers once. Admin decides which are enabled and assigned to boxes.
insert into public.serial_pool(id,serial,is_enabled)
select n, 'MB-' || lpad(n::text,6,'0'), false from generate_series(1,100) n
on conflict(id) do nothing;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,full_name,phone,address)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),coalesce(new.raw_user_meta_data->>'phone',''),coalesce(new.raw_user_meta_data->>'address',''))
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.mystery_boxes enable row level security;
alter table public.serial_pool enable row level security;
alter table public.orders enable row level security;
alter table public.issued_tickets enable row level security;
alter table public.announcements enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select to authenticated using(auth.uid()=id);
drop policy if exists "boxes public read active" on public.mystery_boxes;
create policy "boxes public read active" on public.mystery_boxes for select to anon,authenticated using(is_active=true);
drop policy if exists "issued tickets own read" on public.issued_tickets;
create policy "issued tickets own read" on public.issued_tickets for select to authenticated using(auth.uid()=user_id);
drop policy if exists "orders own read" on public.orders;
create policy "orders own read" on public.orders for select to authenticated using(auth.uid()=user_id);
drop policy if exists "announcements public read" on public.announcements;
create policy "announcements public read" on public.announcements for select to anon,authenticated using(is_published=true);
-- No direct customer write policies. All writes go through the authenticated Worker with service-role key.

-- Create your first admin after signup, using the Auth user's UUID:
-- update public.profiles set role='admin' where id='YOUR_AUTH_USER_UUID';

create or replace function public.approve_order_issue_ticket(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare o public.orders%rowtype; s public.serial_pool%rowtype; t public.issued_tickets%rowtype;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if o.status='paid' then
   select * into t from public.issued_tickets where order_id=o.id;
   return jsonb_build_object('ticket_id',t.id,'serial_id',t.serial_id,'already_issued',true);
 end if;
 if o.status <> 'pending_verification' then raise exception 'Order is not awaiting payment verification'; end if;
 select sp.* into s from public.serial_pool sp
 where sp.box_id=o.box_id and sp.is_enabled=true
 and not exists(select 1 from public.issued_tickets it where it.serial_id=sp.id)
 order by sp.id limit 1 for update skip locked;
 if not found then raise exception 'No enabled unassigned serial remains for this box'; end if;
 insert into public.issued_tickets(order_id,user_id,box_id,serial_id)
 values(o.id,o.user_id,o.box_id,s.id) returning * into t;
 update public.orders set status='paid',updated_at=now() where id=o.id;
 return jsonb_build_object('ticket_id',t.id,'serial_id',s.id,'serial',s.serial,'already_issued',false);
end; $$;

create or replace function public.create_pending_order(
 p_user_id uuid,p_box_id uuid,p_full_name text,p_phone text,p_delivery_address text,
 p_payment_method text,p_sender_number text,p_transaction_id text
) returns public.orders language plpgsql security definer set search_path=public as $$
declare b public.mystery_boxes%rowtype; o public.orders%rowtype;
begin
 select * into b from public.mystery_boxes where id=p_box_id and is_active=true for update;
 if not found then raise exception 'Mystery Box is not available'; end if;
 if b.stock < 1 then raise exception 'Mystery Box is sold out'; end if;
 if exists(select 1 from public.orders where transaction_id=p_transaction_id) then raise exception 'Transaction ID already submitted'; end if;
 update public.mystery_boxes set stock=stock-1 where id=b.id;
 insert into public.orders(user_id,box_id,amount,status,full_name,phone,delivery_address,payment_method,sender_number,transaction_id)
 values(p_user_id,b.id,b.price,'pending_verification',p_full_name,p_phone,p_delivery_address,p_payment_method,p_sender_number,p_transaction_id)
 returning * into o;
 return o;
end; $$;

create or replace function public.reject_order_restore_stock(p_order_id uuid,p_reason text default 'Payment could not be verified')
returns public.orders language plpgsql security definer set search_path=public as $$
declare o public.orders%rowtype;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if o.status <> 'pending_verification' then raise exception 'Order is not awaiting verification'; end if;
 update public.orders set status='rejected',payment_note=left(p_reason,300),updated_at=now() where id=o.id returning * into o;
 update public.mystery_boxes set stock=stock+1 where id=o.box_id;
 return o;
end; $$;

-- These privileged RPCs are intended to be called only by the server Worker.
revoke all on function public.approve_order_issue_ticket(uuid) from public, anon, authenticated;
grant execute on function public.approve_order_issue_ticket(uuid) to service_role;
revoke all on function public.create_pending_order(uuid,uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.create_pending_order(uuid,uuid,text,text,text,text,text,text) to service_role;
revoke all on function public.reject_order_restore_stock(uuid,text) from public, anon, authenticated;
grant execute on function public.reject_order_restore_stock(uuid,text) to service_role;

create unique index if not exists orders_transaction_id_unique on public.orders(transaction_id) where transaction_id is not null;
