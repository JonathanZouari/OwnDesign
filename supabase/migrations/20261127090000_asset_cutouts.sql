-- Furniture cutouts for the moodboard. A cutout is an inspiration_assets row with kind 'cutout' whose
-- source_asset_id points at the photo it was cut from. Photos keep their own limit of 30 per project,
-- cutouts get a separate limit of 60, so cutouts never block photo uploads.

-- 1. Kinds: the upload route still accepts only inspiration and existing_item; 'cutout' is set by the backend.
alter table public.inspiration_assets drop constraint inspiration_assets_kind_check;
alter table public.inspiration_assets add constraint inspiration_assets_kind_check
  check (kind in ('inspiration', 'existing_item', 'cutout'));

-- 2. Source photo and stored detections. A cutout keeps existing if its source photo is deleted.
alter table public.inspiration_assets
  add column source_asset_id uuid references public.inspiration_assets on delete set null,
  add column detections jsonb,
  add constraint inspiration_assets_source_only_for_cutouts check (source_asset_id is null or kind = 'cutout'),
  add constraint inspiration_assets_detections_shape check (
    detections is null or (jsonb_typeof(detections) = 'array' and jsonb_array_length(detections) <= 20)
  );
create index inspiration_assets_source_idx on public.inspiration_assets (source_asset_id);

-- 3. Quota per kind: photos (30) and cutouts (60) are counted separately, under the same project lock.
create or replace function public.enforce_asset_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind_limit int := case when new.kind = 'cutout' then 60 else 30 end;
begin
  perform 1 from public.projects where id = new.project_id for update;
  if (select count(*) from public.inspiration_assets
       where project_id = new.project_id and (kind = 'cutout') = (new.kind = 'cutout')) >= kind_limit then
    raise exception 'asset quota reached' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.enforce_asset_quota() from public, anon, authenticated;

-- 4. Daily cap on cutout runs per user. Each run uses CPU, so the cap bounds one user's share of the server.
-- Every attempt counts, including failed ones, because the work was started.
create table public.cutout_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index cutout_requests_user_idx on public.cutout_requests (user_id, created_at);
alter table public.cutout_requests enable row level security;
revoke all on public.cutout_requests from anon, authenticated;
grant select, insert, delete on public.cutout_requests to service_role;

create function public.reserve_cutout(p_user uuid, p_cap int) returns void
language plpgsql security definer set search_path = '' as $$
declare used int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 1));
  delete from public.cutout_requests where user_id = p_user and created_at <= now() - interval '1 day';
  select count(*) into used from public.cutout_requests where user_id = p_user;
  if used >= p_cap then
    raise exception 'daily cutout cap reached' using errcode = 'P0001';
  end if;
  insert into public.cutout_requests (user_id) values (p_user);
end $$;

revoke all on function public.reserve_cutout(uuid, int) from public, anon, authenticated;
grant execute on function public.reserve_cutout(uuid, int) to service_role;
