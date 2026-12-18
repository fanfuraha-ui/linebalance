-- LineBalance Lite: database schema (Supabase / Postgres 15)
-- Tablets write here through PostgREST with row-level security. Every row a
-- tablet creates carries a UUID made on the tablet, so retries are harmless.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tenancy
create table factories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  county      text,
  join_code   text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at  timestamptz not null default now()
);

create table factory_members (
  factory_id  uuid not null references factories(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('supervisor', 'manager', 'admin')),
  created_at  timestamptz not null default now(),
  primary key (factory_id, user_id)
);

-- Is the signed-in user (a tablet or a manager) a member of this factory?
create or replace function is_member(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from factory_members m where m.factory_id = f and m.user_id = auth.uid());
$$;

create or replace function is_manager(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from factory_members m where m.factory_id = f and m.user_id = auth.uid() and m.role in ('manager', 'admin'));
$$;

-- A tablet signs in anonymously, then joins with the code printed on the setup sheet.
create or replace function join_factory(code text, member_role text default 'supervisor') returns uuid
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if member_role not in ('supervisor') then raise exception 'tablets join as supervisor'; end if;
  select id into f from factories where join_code = upper(code);
  if f is null then raise exception 'unknown join code'; end if;
  insert into factory_members (factory_id, user_id, role) values (f, auth.uid(), member_role)
    on conflict (factory_id, user_id) do nothing;
  return f;
end $$;

-- ------------------------------------------------------------------ line set-up
create table lines (
  id               uuid primary key default gen_random_uuid(),
  factory_id       uuid not null references factories(id) on delete cascade,
  name             text not null,
  shift_start      time not null default '07:30',
  shift_minutes    int  not null default 570 check (shift_minutes between 60 and 900),
  plan_efficiency  numeric(4,3) not null default 0.75 check (plan_efficiency between 0.3 and 1.2),
  idle_minutes     int  not null default 20,
  bundle_size      int  not null default 10,
  spare_machines   jsonb not null default '{}'::jsonb,       -- {"SNLS":1,"OL":1}
  current_style_id uuid,
  created_at       timestamptz not null default now()
);

create table styles (
  id          uuid primary key default gen_random_uuid(),
  factory_id  uuid not null references factories(id) on delete cascade,
  code        text not null,
  name        text not null,
  colours     text[] not null default '{}',
  created_at  timestamptz not null default now(),
  unique (factory_id, code)
);
alter table lines add constraint lines_style_fk foreign key (current_style_id) references styles(id);

create table operations (
  id              uuid primary key default gen_random_uuid(),
  style_id        uuid not null references styles(id) on delete cascade,
  seq             int  not null,
  code            text not null,                          -- P01..P15, printed on coupons
  name_en         text not null,
  name_sw         text not null,
  machine_type    text not null check (machine_type in ('SNLS','OL','FL','BH','BS','DNLS','KANSAI','HELPER','IRON')),
  sam             numeric(6,3) not null check (sam > 0),  -- standard allowed minutes per piece
  helper_offload  numeric(6,3) not null default 0,        -- manual minutes a helper can take over
  offload_en      text,
  offload_sw      text,
  after_codes     text[] not null default '{}',           -- operations that must be done first
  unique (style_id, code),
  unique (style_id, seq)
);

create table operators (
  id            uuid primary key default gen_random_uuid(),
  line_id       uuid not null references lines(id) on delete cascade,
  code          text not null,                            -- printed on the badge QR: OP07
  station       int  not null,
  name          text not null,
  skills        jsonb not null default '{}'::jsonb,       -- {"SNLS":0.82,"OL":0.55}
  operation_id  uuid references operations(id),           -- current seat in the layout
  active        boolean not null default true,
  updated_at    timestamptz not null default now(),
  unique (line_id, code)
);

-- ------------------------------------------------------------------ shop-floor data
create table bundles (
  id          uuid primary key default gen_random_uuid(),
  factory_id  uuid not null references factories(id) on delete cascade,
  style_id    uuid not null references styles(id),
  bundle_key  text not null,                              -- PL-100:C12-007
  cut_no      text not null,
  bundle_no   int  not null,
  size        text not null,
  colour      text,
  qty         int  not null check (qty between 1 and 500),
  created_at  timestamptz not null default now(),
  unique (factory_id, bundle_key)
);

create table scan_events (
  id            uuid primary key,                         -- made on the tablet
  factory_id    uuid not null references factories(id) on delete cascade,
  line_id       uuid not null references lines(id),
  operator_id   uuid not null references operators(id),
  operation_id  uuid not null references operations(id),
  style_code    text not null,
  bundle_key    text,                                     -- null for paper entries without a ticket
  coupon_key    text not null,                            -- PL-100:C12-007:P05, or paper:<uuid>
  qty           int  not null check (qty between 1 and 500),
  scanned_at    timestamptz not null,
  source        text not null check (source in ('scan', 'paper', 'demo')),
  device_id     uuid,
  received_at   timestamptz not null default now(),
  -- One coupon counts once, even if two tablets scan it.
  unique (factory_id, coupon_key)
);
create index scan_events_line_time on scan_events (line_id, scanned_at);
create index scan_events_operator_time on scan_events (operator_id, scanned_at);

create table rebalance_moves (
  id                 uuid primary key,
  line_id            uuid not null references lines(id) on delete cascade,
  operator_id        uuid not null references operators(id),
  kind               text not null check (kind in ('assist', 'move', 'split', 'check')),
  from_operation_id  uuid references operations(id),
  to_operation_id    uuid references operations(id),
  expected_gain_pph  numeric(6,1),
  eff_before         numeric(5,1),
  eff_after          numeric(5,1),
  rule_text          text,
  status             text not null check (status in ('applied', 'skipped')),
  suggested_at       timestamptz not null,
  decided_at         timestamptz
);

-- ------------------------------------------------------------------ views for managers
-- Operations with the line they run on (what tablets pull).
create view v_line_operations with (security_invoker = true) as
  select l.id as line_id, o.*
  from lines l join operations o on o.style_id = l.current_style_id;

-- Pieces per operator per hour, and their efficiency (earned / 60 min).
create view v_operator_hour with (security_invoker = true) as
  select e.line_id, e.operator_id, p.station, p.name,
         date_trunc('hour', e.scanned_at) as hour,
         o.code as operation, sum(e.qty) as pieces,
         round(sum(e.qty * o.sam) / 60 * 100, 1) as efficiency_pct
  from scan_events e
  join operators p on p.id = e.operator_id
  join operations o on o.id = e.operation_id
  group by 1, 2, 3, 4, 5, 6;

-- Daily line summary for the 30-day validation: output, efficiency, paper vs scan share.
create view v_line_day with (security_invoker = true) as
  with last_op as (
    select distinct on (style_id) style_id, id from operations order by style_id, seq desc
  )
  select e.line_id, (e.scanned_at at time zone 'Africa/Nairobi')::date as day,
         sum(e.qty) filter (where e.operation_id = lo.id) as pieces_finished,
         count(*) filter (where e.source = 'paper') as paper_rows,
         count(*) filter (where e.source = 'scan') as scan_rows,
         count(distinct e.operator_id) as operators
  from scan_events e
  join operations o on o.id = e.operation_id
  join last_op lo on lo.style_id = o.style_id
  group by 1, 2;

-- ------------------------------------------------------------------ row-level security
alter table factories        enable row level security;
alter table factory_members  enable row level security;
alter table lines            enable row level security;
alter table styles           enable row level security;
alter table operations       enable row level security;
alter table operators        enable row level security;
alter table bundles          enable row level security;
alter table scan_events      enable row level security;
alter table rebalance_moves  enable row level security;

create policy factory_read on factories for select using (is_member(id));
create policy member_read  on factory_members for select using (user_id = auth.uid() or is_manager(factory_id));

create policy line_read   on lines for select using (is_member(factory_id));
create policy line_write  on lines for all using (is_manager(factory_id)) with check (is_manager(factory_id));
create policy style_read  on styles for select using (is_member(factory_id));
create policy style_write on styles for all using (is_manager(factory_id)) with check (is_manager(factory_id));
create policy op_read     on operations for select using (is_member((select factory_id from styles s where s.id = style_id)));
create policy op_write    on operations for all using (is_manager((select factory_id from styles s where s.id = style_id)))
  with check (is_manager((select factory_id from styles s where s.id = style_id)));

-- Supervisors may change who sits where (rebalance moves) but not names or skills.
create policy operator_read on operators for select using (is_member((select factory_id from lines l where l.id = line_id)));
create policy operator_mgr  on operators for all using (is_manager((select factory_id from lines l where l.id = line_id)))
  with check (is_manager((select factory_id from lines l where l.id = line_id)));
create policy operator_move on operators for update using (is_member((select factory_id from lines l where l.id = line_id)))
  with check (is_member((select factory_id from lines l where l.id = line_id)));
revoke update on operators from authenticated;
grant update (operation_id, updated_at) on operators to authenticated;
grant insert, delete on operators to authenticated;

create policy bundle_rw on bundles for all using (is_member(factory_id)) with check (is_member(factory_id));
-- Scans can be added, never edited or deleted from a tablet (audit trail).
create policy scan_read   on scan_events for select using (is_member(factory_id));
create policy scan_insert on scan_events for insert with check (is_member(factory_id) and line_id in (select id from lines where factory_id = scan_events.factory_id));
create policy move_rw on rebalance_moves for all using (is_member((select factory_id from lines l where l.id = line_id)))
  with check (is_member((select factory_id from lines l where l.id = line_id)));
