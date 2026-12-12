-- Karl Knows · Neighborhood communities (WhatsApp-Communities style)
-- Safe to run more than once: creates only, never drops or deletes data.
-- Run in Supabase: Dashboard → SQL Editor → New query → paste this whole file → Run.
--
-- Model
--   communities          one per SF neighborhood (Marina, Mission, Outer Sunset…)
--   community_groups     groups inside a community; exactly one 'announcements' group per community
--   community_members    who joined a community (joining = subscribed to its announcements) + role
--   group_members        who joined which group
--   community_messages   chat messages; kind = text | alert | offer | request | poll | checkin | system
--                        reactions/poll/check-in state live in jsonb and change only through RPCs below

create extension if not exists pgcrypto;

create table if not exists communities (
  id text primary key,                         -- slug, e.g. 'marina'
  name text not null,
  neighborhood text not null,                  -- matched against a profile's neighborhood
  aliases text[] not null default '{}',        -- other names people type ('cow hollow', 'sunset')
  emoji text default '🏘️',
  description text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create table if not exists community_groups (
  id text primary key,                         -- e.g. 'marina-announcements'
  community_id text not null references communities(id) on delete cascade,
  kind text not null default 'group' check (kind in ('announcements','group')),
  name text not null,
  emoji text default '💬',
  description text,
  admin_only boolean not null default false,   -- only admins/moderators may post (announcements)
  sort int not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists community_groups_cid on community_groups(community_id);

create table if not exists community_members (
  community_id text not null references communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','moderator','admin')),
  display_name text,
  muted boolean not null default false,
  skills text[] not null default '{}',         -- 'nurse', 'electrician', 'Cantonese speaker'
  supplies text[] not null default '{}',       -- 'generator', 'truck', 'sandbags'
  block text,                                  -- rough location, e.g. 'Chestnut & Scott' (never a full address)
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
alter table community_members add column if not exists skills text[] not null default '{}';
alter table community_members add column if not exists supplies text[] not null default '{}';
alter table community_members add column if not exists block text;

create table if not exists group_members (
  group_id text not null references community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists community_messages (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references community_groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,   -- null = seeded neighbor or Karl
  author_name text not null default 'Neighbor',
  author_role text not null default 'member',                  -- member | moderator | admin | official | karl
  kind text not null default 'text' check (kind in ('text','alert','offer','request','poll','checkin','system')),
  body text not null default '',
  meta jsonb not null default '{}'::jsonb,                      -- poll options/votes, check-in answers, offer status, alert key
  reply_to uuid references community_messages(id) on delete set null,
  pinned boolean not null default false,
  reactions jsonb not null default '{}'::jsonb,                 -- {"👍": ["uid", ...]}
  created_at timestamptz not null default now()
);
create index if not exists community_messages_group_time on community_messages(group_id, created_at desc);
-- One copy of each official alert per group (auto-post dedupe).
create unique index if not exists community_messages_alert_key on community_messages(group_id, (meta->>'key')) where kind = 'alert';

-- ---------- helpers ----------
create or replace function community_role(cid text) returns text
language sql stable security definer set search_path = public as $$
  select role from community_members where community_id = cid and user_id = auth.uid()
$$;

create or replace function is_group_member(gid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from group_members where group_id = gid and user_id = auth.uid())
      or exists(select 1 from community_groups g join community_members m on m.community_id = g.community_id
                where g.id = gid and g.kind = 'announcements' and m.user_id = auth.uid())
$$;

-- ---------- row level security ----------
alter table communities enable row level security;
alter table community_groups enable row level security;
alter table community_members enable row level security;
alter table group_members enable row level security;
alter table community_messages enable row level security;

do $$ begin
  -- Anyone (even signed out) can browse communities, groups and announcements.
  create policy "communities readable" on communities for select using (true);
  create policy "groups readable" on community_groups for select using (true);
  create policy "members create groups" on community_groups for insert to authenticated with check (
    kind = 'group' and admin_only = false and community_role(community_id) is not null);
  create policy "members readable" on community_members for select to authenticated using (true);
  create policy "group members readable" on group_members for select to authenticated using (true);

  -- Join / leave yourself. Role changes go through set_member_role().
  create policy "join community" on community_members for insert to authenticated with check (user_id = auth.uid() and role = 'member');
  create policy "update own membership" on community_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and role = community_role(community_id));
  create policy "leave community" on community_members for delete to authenticated using (user_id = auth.uid());
  create policy "join group" on group_members for insert to authenticated with check (user_id = auth.uid());
  create policy "update own group membership" on group_members for update to authenticated using (user_id = auth.uid());
  create policy "leave group" on group_members for delete to authenticated using (user_id = auth.uid());

  -- Messages: announcements are public; group chats are for members.
  create policy "read messages" on community_messages for select using (
    exists(select 1 from community_groups g where g.id = group_id and g.kind = 'announcements') or is_group_member(group_id)
  );
  create policy "post messages" on community_messages for insert to authenticated with check (
    user_id = auth.uid() and kind in ('text','offer','request','poll','checkin') and is_group_member(group_id)
    and (not (select admin_only from community_groups where id = group_id)
         or community_role((select community_id from community_groups where id = group_id)) in ('admin','moderator'))
  );
  create policy "delete own or moderate" on community_messages for delete to authenticated using (
    user_id = auth.uid() or community_role((select community_id from community_groups where id = group_id)) in ('admin','moderator')
  );
exception when duplicate_object then null; end $$;

-- ---------- RPCs (atomic updates to shared jsonb state) ----------
-- op: 'react' (arg = emoji), 'vote' (arg = option index), 'checkin' (arg = 'safe' | 'help'),
--     'claim' (offer/request: arg ignored), 'pin' / 'unpin' (admins & moderators)
create or replace function community_act(mid uuid, op text, arg text default null, who text default null)
returns community_messages
language plpgsql security definer set search_path = public as $$
declare
  m community_messages; uid text := auth.uid()::text; cid text; r text; lst jsonb;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into m from community_messages where id = mid for update;
  if not found then raise exception 'message not found'; end if;
  if not is_group_member(m.group_id) then raise exception 'join the group first'; end if;
  select community_id into cid from community_groups where id = m.group_id;

  if op = 'react' then
    lst := coalesce(m.reactions->arg, '[]'::jsonb);
    if lst ? uid then lst := lst - uid; else lst := lst || to_jsonb(uid); end if;
    m.reactions := case when jsonb_array_length(lst) = 0 then m.reactions - arg else jsonb_set(m.reactions, array[arg], lst) end;
  elsif op = 'vote' and m.kind = 'poll' then
    -- one vote per person: remove from every option, then add to the chosen one
    m.meta := jsonb_set(m.meta, '{votes}', coalesce((
      select jsonb_object_agg(k, v - uid) from jsonb_each(coalesce(m.meta->'votes','{}'::jsonb)) as e(k, v)), '{}'::jsonb));
    m.meta := jsonb_set(m.meta, array['votes', arg], coalesce(m.meta->'votes'->arg, '[]'::jsonb) || to_jsonb(uid));
  elsif op = 'checkin' and m.kind = 'checkin' then
    m.meta := jsonb_set(m.meta, array['answers', uid],
      jsonb_build_object('status', arg, 'name', coalesce(who, 'Neighbor'), 'at', now()), true);
  elsif op = 'claim' and m.kind in ('offer','request') then
    m.meta := m.meta || jsonb_build_object('status', 'matched', 'claimedBy', uid, 'claimedName', coalesce(who, 'Neighbor'), 'claimedAt', now());
  elsif op in ('pin','unpin') then
    r := community_role(cid);
    if r not in ('admin','moderator') then raise exception 'only admins and moderators can pin'; end if;
    m.pinned := op = 'pin';
  else
    raise exception 'unknown action %', op;
  end if;

  update community_messages set reactions = m.reactions, meta = m.meta, pinned = m.pinned where id = mid;
  return m;
end $$;

-- Admins promote/demote members.
create or replace function set_member_role(cid text, target uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if community_role(cid) <> 'admin' then raise exception 'only admins can change roles'; end if;
  if new_role not in ('member','moderator','admin') then raise exception 'bad role'; end if;
  update community_members set role = new_role where community_id = cid and user_id = target;
end $$;

grant execute on function community_act(uuid, text, text, text) to authenticated;
grant execute on function set_member_role(text, uuid, text) to authenticated;
grant execute on function community_role(text) to authenticated, anon;
grant execute on function is_group_member(text) to authenticated, anon;

-- Safety check-in heatmap feed for the live map: counts per community, no names or user ids.
create or replace view community_checkin_heat with (security_invoker = false) as
select c.id as community_id, c.name, c.lat, c.lng,
  count(*) filter (where a.value->>'status' = 'safe') as safe,
  count(*) filter (where a.value->>'status' = 'help') as need_help,
  max(m.created_at) as last_checkin_at
from community_messages m
join community_groups g on g.id = m.group_id
join communities c on c.id = g.community_id
cross join lateral jsonb_each(coalesce(m.meta->'answers','{}'::jsonb)) a
where m.kind = 'checkin' and m.created_at > now() - interval '3 days'
group by c.id, c.name, c.lat, c.lng;
grant select on community_checkin_heat to anon, authenticated;

-- ---------- realtime ----------
do $$ begin
  alter publication supabase_realtime add table community_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
alter table community_messages replica identity full;

-- ---------- SF neighborhood communities (structure only, no messages) ----------
insert into communities (id, name, neighborhood, aliases, emoji, description, lat, lng) values
  ('marina', 'Marina Neighbors', 'Marina', '{marina district,cow hollow}', '⛵', 'Marina and Cow Hollow. Landfill + liquefaction zone: quake and king-tide prep together.', 37.8037, -122.4368),
  ('mission', 'Mission Mutual Aid', 'Mission', '{mission district,the mission}', '🌮', 'The Mission. Bilingual (English/Español). Flooding around 17th & Folsom, heat, outages.', 37.7599, -122.4148),
  ('outer-sunset', 'Outer Sunset Neighbors', 'Outer Sunset', '{sunset,outer sunset,inner sunset}', '🌅', 'Ocean Beach to 19th Ave. Coastal flooding, wind, lots of seniors living alone.', 37.7550, -122.5010),
  ('richmond', 'Richmond District Ready', 'Richmond', '{outer richmond,inner richmond}', '🌳', 'Inner and Outer Richmond. Multilingual (English/中文/Русский).', 37.7800, -122.4830),
  ('tenderloin', 'Tenderloin Together', 'Tenderloin', '{tl}', '🏙️', 'SROs, seniors and unhoused neighbors. Cooling/warming centers and food.', 37.7847, -122.4141),
  ('bayview', 'Bayview-Hunters Point Ready', 'Bayview', '{bayview,hunters point,bayview-hunters point}', '🌉', 'Sea level rise, air quality and outages. Strong NERT team.', 37.7298, -122.3892),
  ('soma', 'SoMa Neighbors', 'SoMa', '{south of market,soma,mission bay}', '🏗️', 'South of Market and Mission Bay. High-rise residents and families.', 37.7785, -122.4056),
  ('chinatown', 'Chinatown 華埠街坊', 'Chinatown', '{chinatown,north beach}', '🏮', 'Chinatown and North Beach. Cantonese/Mandarin/English.', 37.7941, -122.4078)
on conflict (id) do nothing;

insert into community_groups (id, community_id, kind, name, emoji, description, admin_only, sort)
select c.id || '-announcements', c.id, 'announcements', 'Announcements', '📣', 'Official alerts and updates from moderators. Everyone in the community gets these.', true, 0 from communities c
on conflict (id) do nothing;

-- One general chat per community. Neighbors create block/building/NERT groups themselves; no fake messages are seeded.
insert into community_groups (id, community_id, kind, name, emoji, description, admin_only, sort)
select c.id || '-general', c.id, 'group', 'Neighbors chat', '💬', 'Everyone in ' || c.neighborhood || '. Ask for help, offer help, share what you see.', false, 10 from communities c
on conflict (id) do nothing;
