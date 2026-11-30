-- Family Tree schema. Paste this whole file into Supabase -> SQL Editor -> Run.
-- Then open the app: the first visit asks you to name the tree and choose the family code.
-- Safe to re-run later (existing people, connections and the family code are kept).

create extension if not exists pgcrypto;

-- One row: the family's display name and the shared join code.
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  family_name text not null default 'Our Family',
  family_code text not null
);

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  age int check (age between 0 and 130),
  birthday date,
  country text,
  region text,
  bio text check (length(bio) <= 2000),
  photo_url text,
  deceased boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Directed edges. Symmetric types (spouse/sibling/cousin) are stored once.
create table if not exists public.relationships (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.people(id) on delete cascade,
  to_id uuid not null references public.people(id) on delete cascade,
  type text not null check (type in
    ('parent_of','spouse_of','sibling_of','grandparent_of','aunt_uncle_of','cousin_of')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id),
  unique (from_id, to_id, type)
);

-- Lock the tables: no direct access. Everything goes through the functions below,
-- which require the family code.
alter table public.settings enable row level security;
alter table public.people enable row level security;
alter table public.relationships enable row level security;

create or replace function public._ft_check(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from settings where lower(family_code) = lower(trim(p_code))) then
    raise exception 'Invalid family code' using errcode = '28000';
  end if;
end $$;

create or replace function public.ft_check_code(p_code text) returns text
language sql security definer set search_path = public as $$
  select family_name from settings where lower(family_code) = lower(trim(p_code));
$$;

create or replace function public.ft_list_people(p_code text) returns setof public.people
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  return query select * from people order by full_name;
end $$;

create or replace function public.ft_list_relationships(p_code text) returns setof public.relationships
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  return query select * from relationships;
end $$;

create or replace function public.ft_save_person(p_code text, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform _ft_check(p_code);
  if p->>'id' is null then
    insert into people (full_name, age, birthday, country, region, bio, photo_url, deceased)
    values (trim(p->>'full_name'), (p->>'age')::int, nullif(p->>'birthday','')::date,
            nullif(p->>'country',''), nullif(p->>'region',''), nullif(p->>'bio',''),
            nullif(p->>'photo_url',''), coalesce((p->>'deceased')::boolean, false))
    returning id into v_id;
  else
    update people set
      full_name = trim(p->>'full_name'),
      age = (p->>'age')::int,
      birthday = nullif(p->>'birthday','')::date,
      country = nullif(p->>'country',''),
      region = nullif(p->>'region',''),
      bio = nullif(p->>'bio',''),
      photo_url = nullif(p->>'photo_url',''),
      deceased = coalesce((p->>'deceased')::boolean, false),
      updated_at = now()
    where id = (p->>'id')::uuid
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.ft_delete_person(p_code text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  delete from people where id = p_id;
end $$;

create or replace function public.ft_add_relationship(p_code text, p_from uuid, p_to uuid, p_type text)
returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := p_from; b uuid := p_to;
begin
  perform _ft_check(p_code);
  -- store symmetric relationships in one canonical direction to avoid duplicates
  if p_type in ('spouse_of','sibling_of','cousin_of') and a > b then
    a := p_to; b := p_from;
  end if;
  insert into relationships (from_id, to_id, type) values (a, b, p_type)
  on conflict do nothing;
end $$;

create or replace function public.ft_delete_relationship(p_code text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  delete from relationships where id = p_id;
end $$;

create or replace function public.ft_setup_status() returns text
language sql security definer set search_path = public as $$
  select case when exists (select 1 from settings where family_code <> 'change-me-to-something-long')
              then 'ready' else 'new' end;
$$;

-- One-time: the first person to open the app names the tree and picks the code.
create or replace function public.ft_setup(p_name text, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from settings where family_code <> 'change-me-to-something-long') then
    raise exception 'This family tree has already been set up';
  end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Please enter a family name'; end if;
  if length(trim(coalesce(p_code, ''))) < 6 then raise exception 'The family code needs at least 6 characters'; end if;
  insert into settings (id, family_name, family_code) values (1, trim(p_name), trim(p_code))
  on conflict (id) do update set family_name = excluded.family_name, family_code = excluded.family_code;
end $$;

revoke all on function public._ft_check(text) from public, anon, authenticated;
grant execute on function
  public.ft_setup_status(),
  public.ft_setup(text, text),
  public.ft_check_code(text),
  public.ft_list_people(text),
  public.ft_list_relationships(text),
  public.ft_save_person(text, jsonb),
  public.ft_delete_person(text, uuid),
  public.ft_add_relationship(text, uuid, uuid, text),
  public.ft_delete_relationship(text, uuid)
to anon, authenticated;

-- Photo storage: public-read bucket, images only, 5 MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "family photo uploads" on storage.objects;
create policy "family photo uploads" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'photos');
