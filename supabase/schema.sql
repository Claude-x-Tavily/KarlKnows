create table if not exists rumor_checks (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  claim text not null,
  verdict text,
  explanation text,
  evidence jsonb
);
create table if not exists plans (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  address text,
  lang text,
  plan jsonb
);
alter table rumor_checks enable row level security;
alter table plans enable row level security;
