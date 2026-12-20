-- ============================================================================
-- My Spents · Initial database schema
-- Apply this migration in Supabase: SQL Editor -> New query -> Run.
-- It is safe to run again (uses IF NOT EXISTS / CREATE OR REPLACE).
-- ============================================================================

-- gen_random_uuid() is built into PostgreSQL 13+ and Supabase projects.

-- ---------------------------------------------------------------------------
-- Shared helper: keep updated_at accurate
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- A. Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null default '',
  default_currency text not null default 'INR' check (default_currency ~ '^[A-Z]{3}$'),
  theme_preference text not null default 'lavender' check (theme_preference in ('lavender', 'mist', 'rose')),
  notify_daily_reminder boolean not null default false,
  notify_monthly_summary boolean not null default true,
  notify_repayment_due boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Categories (default list is seeded for each new account, and can be managed)
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text not null default 'pricetag-outline' check (char_length(icon) between 1 and 60),
  color text not null default '#6D28D9' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_default boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists categories_user_name_lower_idx
  on public.categories (user_id, lower(name));
create index if not exists categories_user_sort_idx
  on public.categories (user_id, is_default desc, sort_order, name);

-- ---------------------------------------------------------------------------
-- B. Expenses
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  expense_name text not null check (char_length(btrim(expense_name)) between 1 and 120),
  amount numeric(14, 2) not null check (amount > 0),
  category text not null check (char_length(btrim(category)) between 1 and 40),
  transaction_date date not null,
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  payment_method text not null check (
    payment_method in ('Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Bank Transfer', 'Other')
  ),
  description text check (description is null or char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_user_date_idx
  on public.expenses (user_id, transaction_date desc, created_at desc);
create index if not exists expenses_user_currency_idx
  on public.expenses (user_id, currency);

-- ---------------------------------------------------------------------------
-- C. Lending records
-- ---------------------------------------------------------------------------
create table if not exists public.lending_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  direction text not null default 'lent' check (direction in ('lent', 'borrowed')),
  person_name text not null check (char_length(btrim(person_name)) between 1 and 120),
  original_amount numeric(14, 2) not null check (original_amount > 0),
  outstanding_amount numeric(14, 2) not null default 0 check (
    outstanding_amount >= 0 and outstanding_amount <= original_amount
  ),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  lent_date date not null,
  expected_repayment_date date,
  description text check (description is null or char_length(description) <= 500),
  status text not null default 'pending' check (status in ('pending', 'partial', 'repaid')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lending_records_expected_after_lent check (
    expected_repayment_date is null or expected_repayment_date >= lent_date
  ),
  -- Needed for the composite foreign key on repayments so a repayment can never
  -- point to another user's lending record.
  constraint lending_records_id_user_key unique (id, user_id)
);

create index if not exists lending_records_user_date_idx
  on public.lending_records (user_id, lent_date desc, created_at desc);

-- ---------------------------------------------------------------------------
-- D. Repayment records
-- ---------------------------------------------------------------------------
create table if not exists public.repayments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lending_record_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  repayment_date date not null,
  description text check (description is null or char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint repayments_lending_owner_fkey
    foreign key (lending_record_id, user_id)
    references public.lending_records (id, user_id)
    on delete cascade
);

create index if not exists repayments_user_idx on public.repayments (user_id);
create index if not exists repayments_lending_idx on public.repayments (lending_record_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists expenses_set_updated_at on public.expenses;
create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

drop trigger if exists lending_records_set_updated_at on public.lending_records;
create trigger lending_records_set_updated_at
  before update on public.lending_records
  for each row execute function public.set_updated_at();

drop trigger if exists repayments_set_updated_at on public.repayments;
create trigger repayments_set_updated_at
  before update on public.repayments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Default categories (kept in sync with src/lib/categories.ts)
-- ---------------------------------------------------------------------------
create or replace function public.seed_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.categories where user_id = p_user_id) then
    return;
  end if;

  insert into public.categories (user_id, name, icon, color, is_default, sort_order)
  values
    (p_user_id, 'Food & Dining', 'restaurant-outline', '#F97316', true, 1),
    (p_user_id, 'Groceries', 'basket-outline', '#16A34A', true, 2),
    (p_user_id, 'Transportation', 'car-outline', '#2563EB', true, 3),
    (p_user_id, 'Shopping', 'bag-handle-outline', '#DB2777', true, 4),
    (p_user_id, 'Bills & Utilities', 'receipt-outline', '#0D9488', true, 5),
    (p_user_id, 'Entertainment', 'film-outline', '#9333EA', true, 6),
    (p_user_id, 'Health & Medical', 'medkit-outline', '#E11D48', true, 7),
    (p_user_id, 'Travel', 'airplane-outline', '#0284C7', true, 8),
    (p_user_id, 'Education', 'school-outline', '#4F46E5', true, 9),
    (p_user_id, 'Rent & Housing', 'home-outline', '#B45309', true, 10),
    (p_user_id, 'Personal Care', 'sparkles-outline', '#C026D3', true, 11),
    (p_user_id, 'Family', 'people-outline', '#059669', true, 12),
    (p_user_id, 'Other', 'ellipsis-horizontal-circle-outline', '#64748B', true, 13);
end;
$$;

revoke all on function public.seed_default_categories(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- New user trigger: create profile + categories
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := coalesce(new.email, '');
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  if v_name = '' then
    v_name := split_part(v_email, '@', 1);
  end if;
  v_name := left(v_name, 120);

  insert into public.profiles (id, full_name, email)
  values (new.id, v_name, v_email)
  on conflict (id) do nothing;

  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Can be called by a signed-in user to repair missing profile/categories.
create or replace function public.ensure_user_setup()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := '';
  v_name text := '';
  v_user auth.users%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = v_uid) then
    select * into v_user from auth.users where id = v_uid;
    if not found then
      raise exception 'User account not found.';
    end if;
    v_email := coalesce(v_user.email, '');
    v_name := btrim(coalesce(v_user.raw_user_meta_data ->> 'full_name', ''));
    if v_name = '' then
      v_name := split_part(v_email, '@', 1);
    end if;
    v_name := left(v_name, 120);
    insert into public.profiles (id, full_name, email)
    values (v_uid, v_name, v_email)
    on conflict (id) do nothing;
  end if;

  perform public.seed_default_categories(v_uid);
end;
$$;

revoke all on function public.ensure_user_setup() from public, anon;
grant execute on function public.ensure_user_setup() to authenticated;

-- ---------------------------------------------------------------------------
-- Category management (atomic, owner-only)
-- ---------------------------------------------------------------------------
create or replace function public.update_category(
  p_category_id uuid,
  p_new_name text,
  p_icon text,
  p_color text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old_name text;
  v_new_name text := btrim(regexp_replace(coalesce(p_new_name, ''), '\s+', ' ', 'g'));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if v_new_name = '' or char_length(v_new_name) > 40 then
    raise exception 'Category name must be between 1 and 40 characters.';
  end if;
  if p_icon is null or btrim(p_icon) = '' or char_length(p_icon) > 60 then
    raise exception 'Choose an icon for the category.';
  end if;
  if p_color is null or p_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Choose a valid color for the category.';
  end if;

  select name into v_old_name
  from public.categories
  where id = p_category_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'Category not found.';
  end if;

  if lower(v_new_name) <> lower(v_old_name) and exists (
    select 1 from public.categories
    where user_id = v_uid and lower(name) = lower(v_new_name) and id <> p_category_id
  ) then
    raise exception 'A category with this name already exists.' using errcode = '23505';
  end if;

  update public.categories
  set name = v_new_name, icon = btrim(p_icon), color = p_color
  where id = p_category_id and user_id = v_uid;

  -- Renaming a category keeps existing expenses attached to it.
  if v_new_name <> v_old_name then
    update public.expenses
    set category = v_new_name
    where user_id = v_uid and category = v_old_name;
  end if;
end;
$$;

revoke all on function public.update_category(uuid, text, text, text) from public, anon;
grant execute on function public.update_category(uuid, text, text, text) to authenticated;

create or replace function public.delete_category(p_category_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_is_default boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select name, is_default into v_name, v_is_default
  from public.categories
  where id = p_category_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'Category not found.';
  end if;
  if v_is_default then
    raise exception 'Default categories cannot be deleted. You can rename them instead.';
  end if;
  if exists (
    select 1 from public.expenses where user_id = v_uid and category = v_name
  ) then
    raise exception 'This category is used by transactions. Move or delete those transactions first.';
  end if;

  delete from public.categories where id = p_category_id and user_id = v_uid;
end;
$$;

revoke all on function public.delete_category(uuid) from public, anon;
grant execute on function public.delete_category(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Lending and repayment consistency
-- ---------------------------------------------------------------------------
-- Always derive outstanding amount and status on the server.
create or replace function public.normalize_lending_record()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_paid numeric(14, 2) := 0;
begin
  if tg_op = 'INSERT' then
    new.outstanding_amount := new.original_amount;
    new.status := 'pending';
    return new;
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.repayments
  where lending_record_id = new.id;

  if v_paid > new.original_amount then
    raise exception 'The amount lent cannot be less than the total already repaid (%).',
      to_char(v_paid, 'FM999999999990.00');
  end if;

  new.outstanding_amount := new.original_amount - v_paid;
  if v_paid <= 0 then
    new.status := 'pending';
  elsif v_paid < new.original_amount then
    new.status := 'partial';
  else
    new.status := 'repaid';
  end if;
  return new;
end;
$$;

revoke all on function public.normalize_lending_record() from public, anon, authenticated;

drop trigger if exists lending_records_normalize on public.lending_records;
create trigger lending_records_normalize
  before insert or update on public.lending_records
  for each row execute function public.normalize_lending_record();

-- Locks the lending row first, then recalculates from all repayments.
-- The lock makes concurrent repayments safe: the second one waits and then
-- sees the first one, so the total can never pass the original amount.
create or replace function public.recalc_lending_record(p_lending_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_original numeric(14, 2);
  v_paid numeric(14, 2) := 0;
begin
  select original_amount into v_original
  from public.lending_records
  where id = p_lending_id
  for update;

  if not found then
    return;
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.repayments
  where lending_record_id = p_lending_id;

  if v_paid > v_original then
    raise exception 'Repayment total cannot be more than the amount lent.' using errcode = '23514';
  end if;

  update public.lending_records
  set outstanding_amount = v_original - v_paid,
      status = case
        when v_paid <= 0 then 'pending'
        when v_paid < v_original then 'partial'
        else 'repaid'
      end,
      updated_at = now()
  where id = p_lending_id;
end;
$$;

revoke all on function public.recalc_lending_record(uuid) from public, anon, authenticated;

create or replace function public.sync_lending_from_repayment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.recalc_lending_record(old.lending_record_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.recalc_lending_record(new.lending_record_id);
  end if;
  return null;
end;
$$;

revoke all on function public.sync_lending_from_repayment() from public, anon, authenticated;

drop trigger if exists repayments_sync_lending on public.repayments;
create trigger repayments_sync_lending
  after insert or update or delete on public.repayments
  for each row execute function public.sync_lending_from_repayment();

-- ---------------------------------------------------------------------------
-- Row Level Security: every row belongs to exactly one auth user
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.lending_records enable row level security;
alter table public.repayments enable row level security;

-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Expenses
drop policy if exists "expenses_select_own" on public.expenses;
create policy "expenses_select_own" on public.expenses
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "expenses_insert_own" on public.expenses;
create policy "expenses_insert_own" on public.expenses
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "expenses_update_own" on public.expenses;
create policy "expenses_update_own" on public.expenses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "expenses_delete_own" on public.expenses;
create policy "expenses_delete_own" on public.expenses
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Lending records
drop policy if exists "lending_records_select_own" on public.lending_records;
create policy "lending_records_select_own" on public.lending_records
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "lending_records_insert_own" on public.lending_records;
create policy "lending_records_insert_own" on public.lending_records
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "lending_records_update_own" on public.lending_records;
create policy "lending_records_update_own" on public.lending_records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "lending_records_delete_own" on public.lending_records;
create policy "lending_records_delete_own" on public.lending_records
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Repayments: must be owned by the user AND point to the user's lending record.
drop policy if exists "repayments_select_own" on public.repayments;
create policy "repayments_select_own" on public.repayments
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "repayments_insert_own" on public.repayments;
create policy "repayments_insert_own" on public.repayments
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.lending_records l
      where l.id = lending_record_id and l.user_id = (select auth.uid())
    )
  );

drop policy if exists "repayments_update_own" on public.repayments;
create policy "repayments_update_own" on public.repayments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.lending_records l
      where l.id = lending_record_id and l.user_id = (select auth.uid())
    )
  );

drop policy if exists "repayments_delete_own" on public.repayments;
create policy "repayments_delete_own" on public.repayments
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only; anonymous visitors get no table access
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.categories, public.expenses, public.lending_records, public.repayments from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.lending_records to authenticated;
grant select, insert, update, delete on public.repayments to authenticated;

-- ---------------------------------------------------------------------------
-- Backfill for accounts that already exist in this Supabase project
-- ---------------------------------------------------------------------------
insert into public.profiles (id, full_name, email)
select
  u.id,
  left(
    coalesce(
      nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'My Spents user'
    ),
    120
  ),
  coalesce(u.email, '')
from auth.users u
on conflict (id) do nothing;

do $$
declare
  r record;
begin
  for r in select id from auth.users loop
    perform public.seed_default_categories(r.id);
  end loop;
end;
$$;

-- Backfill: direction column for lending records (added for borrowed money support).
alter table public.lending_records add column if not exists direction text not null default 'lent';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'lending_records_direction_check'
  ) then
    alter table public.lending_records
      add constraint lending_records_direction_check check (direction in ('lent', 'borrowed'));
  end if;
end;
$$;

-- Ask the Supabase API to reload its table and function cache.
notify pgrst, 'reload schema';
