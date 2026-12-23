-- Home Base: run this once in Supabase (SQL Editor > New query > paste > Run).
-- Your email addresses go in seed.sql (kept off GitHub), not here.
-- This file is public on GitHub, so it holds structure only. Personal content goes in seed.sql.
create table if not exists members (email text primary key);

-- Only people on the members list can read or change anything.
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  area text not null default 'Home & help',
  owner text not null default 'Both',
  due date,
  notes text default '',
  recur text default '',            -- '', weekly, biweekly, monthly, quarterly, semiannual, yearly
  checklist text,                   -- null = on the board; otherwise the checklist name
  done boolean not null default false,
  done_at timestamptz,
  src text,                         -- where it came from, e.g. gmail:<thread id>
  created_at timestamptz not null default now()
);

create table if not exists dates (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  date date not null
);

create table if not exists ledger (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  payee text not null,
  what text default '',
  amount numeric(10,2) not null,
  kind text not null default 'Paid', -- Paid or Deduction
  created_at timestamptz not null default now()
);

create table if not exists inbox (
  id uuid primary key default gen_random_uuid(),
  body text default '',
  image_path text,
  created_at timestamptz not null default now()
);

alter table members enable row level security;
alter table tasks enable row level security;
alter table dates enable row level security;
alter table ledger enable row level security;
alter table inbox enable row level security;

create policy "members read" on members for select using (is_member());
create policy "household tasks" on tasks for all using (is_member()) with check (is_member());
create policy "household dates" on dates for all using (is_member()) with check (is_member());
create policy "household ledger" on ledger for all using (is_member()) with check (is_member());
create policy "household inbox" on inbox for all using (is_member()) with check (is_member());

-- Private storage for inbox screenshots.
insert into storage.buckets (id, name, public) values ('inbox', 'inbox', false) on conflict do nothing;
create policy "household screenshots read" on storage.objects for select using (bucket_id = 'inbox' and is_member());
create policy "household screenshots add" on storage.objects for insert with check (bucket_id = 'inbox' and is_member());
create policy "household screenshots delete" on storage.objects for delete using (bucket_id = 'inbox' and is_member());


-- Renovation: contractor bids, line-item prices, and reference docs.
create table if not exists bids (
  id uuid primary key default gen_random_uuid(),
  contractor text not null,
  contact text default '',
  status text not null default 'Invited',   -- Invited, Walkthrough, Bid received, Declined, Selected
  phase1 numeric(12,2),
  phase2 numeric(12,2),
  together numeric(12,2),
  start_date text default '',
  duration text default '',
  move_out text default '',
  notes text default '',
  folder text default '',
  created_at timestamptz not null default now()
);
create table if not exists bid_lines (
  bid_id uuid not null references bids(id) on delete cascade,
  item text not null,
  status text default '',                   -- Included, Excluded, Allowance
  price numeric(12,2),
  primary key (bid_id, item)
);
create table if not exists docs (
  id text primary key,
  title text not null,
  body text not null default '',
  updated_at timestamptz not null default now()
);
create table if not exists links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  grp text default 'Purchase and offer',
  sort int,
  created_at timestamptz not null default now()
);
alter table links enable row level security;
create policy "household links" on links for all using (is_member()) with check (is_member());
alter table bids enable row level security;
alter table bid_lines enable row level security;
alter table docs enable row level security;
create policy "household bids" on bids for all using (is_member()) with check (is_member());
create policy "household bid lines" on bid_lines for all using (is_member()) with check (is_member());
create policy "household docs" on docs for all using (is_member()) with check (is_member());

-- Older installs: add the source column if it is missing.
alter table tasks add column if not exists src text;
-- Links and files on to-dos. Files are stored in the private inbox bucket under tasks/.
alter table tasks add column if not exists attachments jsonb not null default '[]'::jsonb;

-- Let signed-in household members reach the tables through the app (the rules above still apply).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function is_member() to authenticated;

-- Live updates between your phones.
alter publication supabase_realtime add table tasks, dates, ledger, inbox, bids, bid_lines, docs, links;

-- Storage boxes: what's in each numbered box and where it's kept. Photos go in the private inbox bucket under boxes/.
create table if not exists boxes (
  id uuid primary key default gen_random_uuid(),
  num int not null unique,                  -- the number on the box and its QR label
  room text default '',                     -- which room it belongs to
  spot text default '',                     -- where it's stored right now, e.g. garage shelf 2
  contents text default '',                 -- one item per line
  photos jsonb not null default '[]'::jsonb,
  unpacked boolean not null default false,
  created_at timestamptz not null default now()
);
alter table boxes enable row level security;
create policy "household boxes" on boxes for all using (is_member()) with check (is_member());
grant select, insert, update, delete on boxes to authenticated;
alter publication supabase_realtime add table boxes;

-- Your own starter content is in seed.sql, which stays off GitHub. Run it after this file.

-- Holidays: gift lists, one per holiday (e.g. "Christmas 2026").
-- A gift can be kept secret from some household members: put their emails in hidden_from.
-- The database itself hides those rows from them, so a surprise stays a surprise on every phone.
alter table members add column if not exists name text;   -- first name shown in the app, e.g. for "Keep secret from ..."
create table if not exists gifts (
  id uuid primary key default gen_random_uuid(),
  holiday text not null default 'Christmas',
  person text not null,                     -- who the gift is for
  grp text not null default 'Family',       -- Family, Colleagues, Direct reports, ...
  gift text not null default '',
  status text not null default 'idea',      -- idea, watching, bought, shipped, arrived, wrapped, given
  est numeric(10,2),
  budget numeric(10,2),
  paid numeric(10,2),
  shop text default '',
  order_no text default '',
  carrier text default '',
  tracking text default '',
  eta date,
  link text default '',
  notes text default '',
  receipts jsonb not null default '[]'::jsonb,
  sort numeric,
  hidden_from text[] not null default '{}', -- lower-case emails of members who must not see this gift
  created_by text default lower(auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);
alter table gifts enable row level security;
create or replace function my_email() returns text language sql stable as $$ select lower(auth.jwt() ->> 'email') $$;
create policy "household gifts, minus surprises" on gifts for all
  using (is_member() and not (my_email() = any(hidden_from)))
  with check (is_member() and not (my_email() = any(hidden_from)));
grant select, insert, update, delete on gifts to authenticated;
grant execute on function my_email() to authenticated;
alter publication supabase_realtime add table gifts;
-- Receipts for gifts live in their own private bucket, in a folder named after the gift,
-- and can only be opened by someone who can see that gift.
insert into storage.buckets (id, name, public) values ('gifts', 'gifts', false) on conflict do nothing;
create policy "gift receipts read" on storage.objects for select using (bucket_id = 'gifts' and is_member() and exists (select 1 from gifts g where g.id::text = split_part(storage.objects.name, '/', 1)));
create policy "gift receipts add" on storage.objects for insert with check (bucket_id = 'gifts' and is_member() and exists (select 1 from gifts g where g.id::text = split_part(storage.objects.name, '/', 1)));
create policy "gift receipts delete" on storage.objects for delete using (bucket_id = 'gifts' and is_member() and exists (select 1 from gifts g where g.id::text = split_part(storage.objects.name, '/', 1)));

-- Holidays, part 2: occasions (holidays and birthdays), shown as tiles.
-- A whole occasion can be hidden from someone (say, a surprise birthday). Its gifts are hidden along with it.
create table if not exists occasions (
  id uuid primary key default gen_random_uuid(),
  name text not null,                       -- e.g. Christmas 2026, Aditya's birthday 2027
  kind text not null default 'holiday',     -- holiday, birthday, anniversary or family (many people's dates on one card)
  date date,
  yearly boolean not null default false,    -- birthdays and anniversaries come back every year
  dates jsonb not null default '[]'::jsonb, -- "family" card: [{"who","md":"MM-DD","kind"}]; a holiday that moves (Diwali): [{"date":"YYYY-MM-DD"}]
  hidden_from text[] not null default '{}', -- lower-case emails of members who must not see it
  created_by text default lower(auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);
alter table occasions enable row level security;
create policy "household occasions, minus surprises" on occasions for all
  using (is_member() and not (my_email() = any(hidden_from)))
  with check (is_member() and not (my_email() = any(hidden_from)));
grant select, insert, update, delete on occasions to authenticated;
alter publication supabase_realtime add table occasions;
alter table gifts add column if not exists occasion_id uuid references occasions(id) on delete cascade;
alter table gifts add column if not exists year int;               -- for yearly cards: which year's celebration the gift is for
-- Turn each existing holiday name into an occasion and link its gifts to it.
insert into occasions (name, kind, date, created_by)
  select distinct g.holiday, 'holiday', case when g.holiday ilike 'christmas %' and substring(g.holiday from '\d{4}') is not null then make_date(substring(g.holiday from '\d{4}')::int, 12, 25) end, null
  from gifts g where g.occasion_id is null and not exists (select 1 from occasions o where o.name = g.holiday);
update gifts g set occasion_id = o.id from occasions o where g.occasion_id is null and o.name = g.holiday;
-- A gift also disappears for anyone who can't see its occasion.
drop policy if exists "household gifts, minus surprises" on gifts;
create policy "household gifts, minus surprises" on gifts for all
  using (is_member() and not (my_email() = any(hidden_from)) and (occasion_id is null or exists (select 1 from occasions o where o.id = gifts.occasion_id)))
  with check (is_member() and not (my_email() = any(hidden_from)) and (occasion_id is null or exists (select 1 from occasions o where o.id = gifts.occasion_id)));

-- Contacts and purchases: people to call, and what we're buying ourselves for the renovation. Safe to run more than once.
create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  role text default '',                     -- what they do, e.g. Escrow officer
  grp text not null default 'Other',        -- House purchase, Lenders, Inspectors, Contractors, ...
  phone text default '',
  email text default '',
  address text default '',
  website text default '',
  notes text default '',
  created_at timestamptz not null default now()
);
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  item text not null,
  grp text not null default 'Other',        -- Lighting and electrical, Plumbing fixtures, Tile, ...
  room text default '',
  status text not null default 'choosing',  -- choosing, picked, ordered, delivered
  qty numeric(10,2) not null default 1,
  price numeric(12,2),                      -- each
  shop text default '',
  link text default '',
  order_no text default '',
  delivery date,
  notes text default '',
  created_at timestamptz not null default now()
);
alter table contacts enable row level security;
alter table purchases enable row level security;
drop policy if exists "household contacts" on contacts;
create policy "household contacts" on contacts for all using (is_member()) with check (is_member());
drop policy if exists "household purchases" on purchases;
create policy "household purchases" on purchases for all using (is_member()) with check (is_member());
grant select, insert, update, delete on contacts, purchases to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contacts') then alter publication supabase_realtime add table contacts; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'purchases') then alter publication supabase_realtime add table purchases; end if;
end $$;

-- Drop-off slot: lets the morning email sweep leave suggestions in Notes to sort, and nothing else.
-- The sweep has a key, not a sign-in. The key can only call drop_notes(), which adds notes and answers with a count.
-- It can't read, change or delete anything. Only a scrambled (hashed) copy of the key is kept, and never on GitHub.
-- To switch the slot off: delete from dropoff.keys;
alter table inbox add column if not exists suggest jsonb;  -- {"title","area","owner","due"} to fill in the to-do form
alter table inbox add column if not exists src text;       -- where it came from, e.g. gmail:<message id>
create schema if not exists dropoff;                       -- not reachable from the app or the web
create table if not exists dropoff.keys (key_hash text primary key, label text not null default '', created_at timestamptz not null default now());
create table if not exists dropoff.seen (src text primary key, at timestamptz not null default now());
revoke all on schema dropoff from public;
create or replace function drop_notes(key text, items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare i jsonb; s text; n int := 0; d text;
begin
  if not exists (select 1 from dropoff.keys k where k.key_hash = encode(sha256(convert_to(coalesce(key, ''), 'UTF8')), 'hex')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 20 then raise exception 'send a list of up to 20 items'; end if;
  perform pg_advisory_xact_lock(hashtext('drop_notes'));
  if (select count(*) from dropoff.seen where at > now() - interval '1 day') + jsonb_array_length(items) > 60 then raise exception 'too many today'; end if;
  for i in select value from jsonb_array_elements(items) loop
    s := left(i ->> 'src', 200);
    if coalesce(btrim(i ->> 'title'), '') = '' or coalesce(s, '') = '' then raise exception 'each item needs a title and a src'; end if;
    insert into dropoff.seen (src) values (s) on conflict do nothing;
    continue when not found;                                -- already dropped off once, even if it was cleared since
    d := i ->> 'due';
    if d is not null and d !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'due must be YYYY-MM-DD'; end if;
    insert into public.inbox (body, src, suggest) values (
      left(coalesce(i ->> 'notes', ''), 2000), s,
      jsonb_build_object('title', left(btrim(i ->> 'title'), 200), 'area', left(i ->> 'area', 40), 'owner', left(i ->> 'owner', 40), 'due', d::date));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function drop_notes(text, jsonb) from public;
grant execute on function drop_notes(text, jsonb) to anon;
