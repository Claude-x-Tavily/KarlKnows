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

-- ---------- seed: SF neighborhood communities ----------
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

insert into community_groups (id, community_id, name, emoji, description, sort) values
  ('marina-chestnut', 'marina', 'Chestnut St block', '🏠', 'Chestnut between Fillmore and Divisadero', 10),
  ('marina-nert', 'marina', 'Marina NERT team', '🦺', 'Neighborhood Emergency Response Team volunteers', 20),
  ('marina-parents', 'marina', 'Marina parents', '🧒', 'School pickups, kid-safe plans, carpools', 30),
  ('marina-seniors', 'marina', 'Seniors & check-ins', '🧓', 'Looking after neighbors who live alone', 40),
  ('marina-3150-fillmore', 'marina', '3150 Fillmore (building)', '🏢', 'Residents of 3150 Fillmore', 50),
  ('mission-17th', 'mission', '17th & Folsom flood block', '🌊', 'Basement units near the old Mission Creek', 10),
  ('mission-familias', 'mission', 'Familias de la Misión', '👨‍👩‍👧', 'Padres y familias · bilingual', 20),
  ('mission-nert', 'mission', 'Mission NERT', '🦺', 'NERT volunteers', 30),
  ('sunset-judah', 'outer-sunset', 'Judah St (40th–48th)', '🏠', 'Judah between 40th and 48th', 10),
  ('sunset-seniors', 'outer-sunset', 'Sunset seniors 長者', '🧓', 'Daily check-ins for neighbors living alone', 20),
  ('sunset-nert', 'outer-sunset', 'Outer Sunset NERT', '🦺', 'NERT volunteers', 30),
  ('richmond-nert', 'richmond', 'Richmond NERT', '🦺', 'NERT volunteers', 10),
  ('tenderloin-sro', 'tenderloin', 'SRO residents', '🏢', 'SRO tenants and building managers', 10),
  ('bayview-nert', 'bayview', 'Bayview NERT', '🦺', 'NERT volunteers', 10),
  ('soma-towers', 'soma', 'High-rise residents', '🏢', 'Elevators, water pumps and stairwell plans', 10),
  ('chinatown-seniors', 'chinatown', '長者互助 Senior mutual aid', '🧓', 'Cantonese-first check-ins', 10)
on conflict (id) do nothing;

-- Seed messages only once per group (skipped if a group already has messages).
insert into community_messages (group_id, author_name, author_role, kind, body, meta, pinned, reactions, created_at)
select v.group_id, v.author_name, v.author_role, v.kind, v.body, v.meta::jsonb, v.pinned, v.reactions::jsonb, now() - (v.mins || ' minutes')::interval
from (values
  ('marina-announcements','Karl (official alerts)','karl','alert','NWS: Coastal Flood Advisory for San Francisco shoreline, 10 AM–2 PM. King tide plus surge could flood Marina Blvd and the Marina Green lots.','{"key":"seed-coastal","severity":"advisory","source":"https://www.weather.gov/mtr/"}',false,'{"🙏":["s1","s2","s3"]}',300),
  ('marina-announcements','Priya (admin)','admin','text','Welcome to Marina Neighbors 👋 Announcements are for official alerts and moderator updates. Chat in the groups below. In an emergency call 911 first.','{}',true,'{"❤️":["s1","s2","s4","s5"]}',2880),
  ('marina-announcements','Priya (admin)','admin','text','Free sandbags this weekend at the Marina Green parking lot (Sat 9–1). Bring proof of address, up to 10 per household.','{"source":"https://www.sfpublicworks.org/services/sandbags"}',false,'{"👍":["s1","s2","s3","s6"]}',240),
  ('marina-announcements','Priya (admin)','admin','poll','When should we hold the block prep night?','{"options":["Tue 7 PM","Thu 7 PM","Sat 10 AM"],"votes":{"0":["s1","s2"],"1":["s3","s4","s5"],"2":["s6"]}}',false,'{}',200),
  ('marina-chestnut','Rosa M.','member','text','Anyone else''s garage drain backing up? Water is pooling by 2250 Chestnut.','{}',false,'{"😮":["s2"]}',95),
  ('marina-chestnut','Tom (moderator)','moderator','text','Reported it to 311 (#311-20261212-4471). Public Works says a crew is coming within 2 hours.','{}',false,'{"🙏":["s1","s3","s4"]}',80),
  ('marina-chestnut','Jules K.','member','offer','I have a generator and 2 spare extension cords. Happy to keep fridges with insulin or CPAP machines running if power goes out.','{"category":"Power","status":"open"}',true,'{"❤️":["s1","s2","s3","s4"]}',70),
  ('marina-chestnut','Ben A.','member','request','Need a ride to the cooling center at the Moscone Rec Center for my dad (uses a cane) around 3 PM.','{"category":"Ride","status":"open"}',false,'{}',40),
  ('marina-chestnut','Rosa M.','member','text','Thanks Tom! Also, Mrs. Chen at 3150 Fillmore doesn''t have a phone with texts. I''ll knock on her door if anything happens.','{}',false,'{"❤️":["s2","s5"]}',25),
  ('marina-nert','Tom (moderator)','moderator','text','NERT staging point if we activate: Marina Middle School yard (3500 Fillmore). Radios on channel 3.','{}',true,'{"👍":["s1","s2"]}',600),
  ('marina-nert','Aisha (NERT)','member','checkin','Monthly drill check-in: are your go-bag and radio ready?','{"answers":{"s1":{"status":"safe","name":"Tom"},"s2":{"status":"safe","name":"Jules K."},"s3":{"status":"help","name":"Ben A."}}}',false,'{}',500),
  ('marina-parents','Lena P.','member','text','If there''s a big quake during school hours, Marina Middle keeps kids on site until a listed adult picks up. Update your emergency card!','{"source":"https://www.sfusd.edu/"}',true,'{"🙏":["s1","s2","s3"]}',720),
  ('marina-parents','Marco D.','member','offer','I walk to Marina Middle at 3 PM every day and can bring 2 extra kids home on Fillmore if parents are stuck downtown.','{"category":"Kids","status":"open"}',false,'{"❤️":["s1"]}',150),
  ('marina-seniors','Rosa M.','member','text','Daily round: checked on Mrs. Chen (91) and Mr. Alvarez. Both fine, Mrs. Chen needs batteries for her flashlight.','{}',false,'{"❤️":["s1","s2"]}',60),
  ('marina-seniors','Jules K.','member','offer','Dropping off AA batteries and water to anyone who needs them on my block this afternoon.','{"category":"Supplies","status":"open"}',false,'{}',45),
  ('marina-3150-fillmore','Building manager','admin','text','Elevator inspection tomorrow 9–11 AM. If you need help with stairs, reply here.','{}',true,'{}',400),
  ('mission-announcements','Karl (official alerts)','karl','alert','Heavy rain tonight. Basements near 17th & Folsom flooded in past storms. Move valuables up and keep drains clear.','{"key":"seed-mission-rain","severity":"warning","source":"https://sfpuc.org/"}',false,'{"🙏":["s1","s2"]}',180),
  ('mission-17th','Diego R.','member','request','Mi apartamento está en el sótano. Need help moving boxes upstairs before 8 PM. Tengo pizza 🍕','{"category":"Hands","status":"open"}',false,'{"💪":["s1","s2"]}',50),
  ('mission-17th','Carmen V.','member','offer','Tengo 20 sacos de arena (sandbags) extra en el garaje, 18th & Shotwell. Come get them.','{"category":"Supplies","status":"open"}',true,'{"🙏":["s1","s2","s3"]}',35),
  ('mission-familias','Carmen V.','moderator','text','Recordatorio: el centro de recursos de la Misión está abierto mañana 10–4. Resource center open tomorrow 10–4.','{}',false,'{"👍":["s1"]}',300),
  ('outer-sunset-announcements','Wei (admin)','admin','text','High surf and wind advisory through tomorrow. Stay off Ocean Beach; secure trash bins and patio furniture.','{"source":"https://www.weather.gov/mtr/"}',true,'{"👍":["s1","s2"]}',150),
  ('sunset-seniors','Wei (admin)','admin','checkin','早晨! Morning check-in for neighbors living alone. Tap safe or need help.','{"answers":{"s1":{"status":"safe","name":"Mrs. Lau"},"s2":{"status":"safe","name":"Mr. Wong"},"s3":{"status":"help","name":"Mrs. Ho (needs groceries)"}}}',false,'{}',90),
  ('sunset-judah','Kevin T.','member','offer','I have a truck and can do hardware-store runs for sandbags and plywood today.','{"category":"Ride","status":"open"}',false,'{"🙌":["s1"]}',120),
  ('tenderloin-announcements','Karl (official alerts)','karl','alert','Cooling center open at Tenderloin Rec Center, 570 Ellis St, 10 AM–8 PM. Water and charging available.','{"key":"seed-tl-cool","severity":"info","source":"https://sf.gov/"}',false,'{}',220),
  ('bayview-announcements','Andre (admin)','admin','text','Air quality is moderate today. N95 masks at the Bayview library while supplies last.','{}',false,'{"👍":["s1"]}',260)
) as v(group_id, author_name, author_role, kind, body, meta, pinned, reactions, mins)
where not exists (select 1 from community_messages x where x.group_id = v.group_id);
