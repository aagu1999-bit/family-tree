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

-- Named families (e.g. "The Agu Family", mom's side, in-laws). Everyone shares one tree;
-- each family just has its own name and invite link, and a person can belong to several.
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  invite_code text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists families_name_key on public.families (lower(name));
create unique index if not exists families_code_key on public.families (lower(invite_code));

create table if not exists public.person_families (
  person_id uuid not null references public.people(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  primary key (person_id, family_id)
);

-- Lock the tables: no direct access. Everything goes through the functions below,
-- which require the family code.
alter table public.settings enable row level security;
alter table public.people enable row level security;
alter table public.relationships enable row level security;
alter table public.families enable row level security;
alter table public.person_families enable row level security;

create or replace function public._ft_check(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- the main code, or any family's invite code, opens the (shared) tree
  if not exists (select 1 from settings where lower(family_code) = lower(trim(p_code)))
     and not exists (select 1 from families where lower(invite_code) = lower(trim(p_code))) then
    raise exception 'Invalid family code' using errcode = '28000';
  end if;
end $$;

create or replace function public.ft_check_code(p_code text) returns text
language sql security definer set search_path = public as $$
  select family_name from settings
  where lower(family_code) = lower(trim(p_code))
     or exists (select 1 from families where lower(invite_code) = lower(trim(p_code)));
$$;

-- Like ft_check_code, but also says which family's invite link was used (if any).
create or replace function public.ft_join(p_code text) returns json
language sql security definer set search_path = public as $$
  select case
    when exists (select 1 from settings where lower(family_code) = lower(trim(p_code)))
      then json_build_object('tree_name', (select family_name from settings limit 1))
    when exists (select 1 from families where lower(invite_code) = lower(trim(p_code)))
      then (select json_build_object('tree_name', (select family_name from settings limit 1),
                                     'family_id', f.id, 'family_name', f.name)
            from families f where lower(f.invite_code) = lower(trim(p_code)) limit 1)
  end;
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

create or replace function public.ft_list_families(p_code text)
returns table (id uuid, name text, invite_code text)
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  -- creation order, so each family keeps the same colour as new ones are added
  return query select f.id, f.name, f.invite_code from families f order by f.created_at, f.name;
end $$;

create or replace function public.ft_list_person_families(p_code text) returns setof public.person_families
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  return query select * from person_families;
end $$;

create or replace function public.ft_create_family(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_slug text;
begin
  perform _ft_check(p_code);
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Please enter a family name'; end if;
  select id into v_id from families where lower(name) = lower(trim(p_name));
  if v_id is not null then return v_id; end if;
  -- invite code: readable slug + random suffix, e.g. "okeke-family-k3x9qz"
  v_slug := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(case when v_slug = '' then 'family' else regexp_replace(v_slug, '^the-', '') end, 30);
  insert into families (name, invite_code)
  values (trim(p_name), v_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 6))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.ft_set_person_families(p_code text, p_person uuid, p_family_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _ft_check(p_code);
  delete from person_families where person_id = p_person;
  insert into person_families (person_id, family_id)
  select p_person, f from unnest(coalesce(p_family_ids, '{}')) f
  on conflict do nothing;
end $$;

-- Add many people at once (names only); returns their ids in the same order.
create or replace function public.ft_bulk_add_people(p_code text, p_names text[], p_family_ids uuid[])
returns uuid[]
language plpgsql security definer set search_path = public as $$
declare v_name text; v_id uuid; v_ids uuid[] := '{}';
begin
  perform _ft_check(p_code);
  if coalesce(array_length(p_names, 1), 0) > 200 then raise exception 'Please add at most 200 names at a time'; end if;
  foreach v_name in array p_names loop
    continue when length(trim(coalesce(v_name, ''))) = 0;
    insert into people (full_name) values (trim(v_name)) returning id into v_id;
    insert into person_families (person_id, family_id)
    select v_id, f from unnest(coalesce(p_family_ids, '{}')) f on conflict do nothing;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $$;

create or replace function public.ft_add_relationships(p_code text, p_edges jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  perform _ft_check(p_code);
  for e in select * from jsonb_array_elements(p_edges) loop
    perform ft_add_relationship(p_code, (e->>'from')::uuid, (e->>'to')::uuid, e->>'type');
  end loop;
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
  public.ft_join(text),
  public.ft_list_families(text),
  public.ft_list_person_families(text),
  public.ft_create_family(text, text),
  public.ft_set_person_families(text, uuid, uuid[]),
  public.ft_bulk_add_people(text, text[], uuid[]),
  public.ft_add_relationships(text, jsonb),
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
