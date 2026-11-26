-- Product catalog and project favorites.
-- Same access model as earlier phases: signed-in users may only READ, and only rows RLS lets
-- them see. Every write goes through the backend (service role) after validation and an
-- RLS-scoped access check. `products` is shared read-only reference data seeded by migration;
-- there is deliberately no insert/update/delete grant for `authenticated` on either table.

create table public.products (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  category text not null check (category in (
    'furniture', 'lighting', 'rugs', 'textiles', 'decor_accessories', 'parquet'
  )),
  product_type text not null check (product_type in (
    'sofa', 'armchair', 'coffee_table', 'bed', 'dresser',
    'ceiling_lamp', 'floor_lamp', 'table_lamp',
    'rug',
    'curtain', 'throw_pillow', 'blanket',
    'mirror', 'wall_art', 'vase',
    'laminate_parquet', 'wood_parquet'
  )),
  name text not null check (char_length(name) between 1 and 120),
  description text not null check (char_length(description) <= 500),
  price numeric(10, 2) not null check (price > 0),
  price_unit text not null check (price_unit in ('unit', 'sqm')),
  color text not null check (char_length(color) between 1 and 40),
  material text not null check (char_length(material) between 1 and 60),
  -- Shape depends on product_type, documented here rather than enforced column by column:
  -- case furniture (sofa, armchair, coffee_table, bed, dresser) {width_cm, depth_cm, height_cm};
  -- flat items (rug, curtain, throw_pillow, blanket, mirror, wall_art)
  -- {length_cm, width_cm}; round items (ceiling_lamp, floor_lamp, table_lamp, vase)
  -- {diameter_cm, height_cm}; parquet {plank_length_cm, plank_width_cm} (kept separate from
  -- the per-sqm pricing unit). The frontend renders whichever keys are present, so a field
  -- that does not apply to a product is simply absent, never shown blank.
  dimensions jsonb not null check (jsonb_typeof(dimensions) = 'object'),
  image_url text not null default 'img/product-placeholder.svg', -- one generic image for every product today; swapping a single row's image needs no schema change
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);
create index products_type_idx on public.products (product_type);
create index products_category_idx on public.products (category);
-- The pairing of category<->product_type and of price_unit='sqm' to parquet only is kept
-- correct by the seed data (Postgres CHECK constraints cannot reference other rows); this is
-- verified by backend/tests/test_products.py, not by a database constraint.

create table public.project_favorites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  product_id text not null references public.products,
  quantity numeric(10, 2) not null check (quantity > 0),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved')),
  added_by uuid references auth.users on delete set null,
  approved_by uuid references auth.users on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((approval_status = 'approved') = (approved_by is not null and approved_at is not null)),
  unique (project_id, product_id) -- one favorites row per product per project; no duplicates
);
create index project_favorites_project_idx on public.project_favorites (project_id);

-- Defense in depth: the backend (backend/app/routes/favorites.py's _validate_quantity) checks
-- first that a quantity is a whole number for a unit-priced product and has at most two decimal
-- places for an area-priced one, and resets approval to "pending" whenever it changes a quantity
-- on an approved favorite. This trigger enforces the same two rules again at the database layer,
-- so they still hold even if a row is written by something other than that route.
create function public.enforce_favorite_quantity_and_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  unit text;
begin
  select price_unit into unit from public.products where id = new.product_id;
  if unit is null then
    raise exception 'unknown product' using errcode = 'P0001';
  end if;
  if round(new.quantity, 2) <> new.quantity then
    raise exception 'quantity accepts at most two decimal places' using errcode = 'P0001';
  end if;
  if unit = 'unit' and new.quantity <> floor(new.quantity) then
    raise exception 'quantity must be a whole number for this product' using errcode = 'P0001';
  end if;
  if TG_OP = 'INSERT' then
    new.approval_status := 'pending';
    new.approved_by := null;
    new.approved_at := null;
  elsif new.quantity is distinct from old.quantity and old.approval_status = 'approved' then
    new.approval_status := 'pending';
    new.approved_by := null;
    new.approved_at := null;
  end if;
  new.updated_at := now();
  return new;
end
$$;
revoke all on function public.enforce_favorite_quantity_and_approval() from public, anon, authenticated;

create trigger favorites_enforce_rules before insert or update on public.project_favorites
  for each row execute function public.enforce_favorite_quantity_and_approval();

alter table public.products enable row level security;
alter table public.project_favorites enable row level security;

revoke all on public.products, public.project_favorites from anon, authenticated;
grant select on public.products, public.project_favorites to authenticated;
grant select, insert, update, delete on public.products, public.project_favorites to service_role;

-- Shared reference data: every signed-in user sees the same catalog.
create policy products_select_all on public.products
  for select to authenticated using (true);

-- Subquery is itself filtered by the caller's RLS on projects: the client of the project and
-- the members of its studio see the project's favorites, nobody else.
create policy favorites_select_via_project on public.project_favorites
  for select to authenticated
  using (project_id in (select id from public.projects));
