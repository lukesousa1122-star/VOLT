-- VOLT Phase 3: community operations, encrypted bot configuration, and account linking.
create table if not exists public.discord_account_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique,
  linked_at timestamptz not null default now()
);
alter table public.discord_account_links enable row level security;
drop policy if exists "Users read own Discord link" on public.discord_account_links;
create policy "Users read own Discord link" on public.discord_account_links for select to authenticated using (user_id = auth.uid());

create table if not exists public.discord_link_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.discord_link_codes enable row level security;
-- No direct policies: codes are created and consumed only by trusted edge functions.

create table if not exists public.community_tickets (
  id uuid primary key default gen_random_uuid(),
  discord_channel_id text unique,
  discord_user_id text not null,
  discord_username text not null,
  subject text not null,
  status text not null default 'open' check (status in ('open','closed')),
  claimed_by text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table if not exists public.community_suggestions (
  id uuid primary key default gen_random_uuid(),
  discord_user_id text not null,
  discord_username text not null,
  content text not null check (char_length(content) between 8 and 1500),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  message_id text,
  created_at timestamptz not null default now()
);
create table if not exists public.community_moderation (
  id uuid primary key default gen_random_uuid(),
  discord_user_id text not null,
  moderator_discord_id text not null,
  action text not null check (action in ('warn','timeout','ban','kick')),
  reason text not null,
  duration_seconds integer,
  created_at timestamptz not null default now()
);
create table if not exists public.community_announcements (
  id uuid primary key default gen_random_uuid(),
  discord_channel_id text not null,
  discord_message_id text,
  author_discord_id text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.community_giveaways (
  id uuid primary key default gen_random_uuid(),
  discord_channel_id text not null,
  message_id text,
  prize text not null,
  ends_at timestamptz not null,
  winner_discord_id text,
  created_at timestamptz not null default now()
);

alter table public.community_tickets enable row level security;
alter table public.community_suggestions enable row level security;
alter table public.community_moderation enable row level security;
alter table public.community_announcements enable row level security;
alter table public.community_giveaways enable row level security;
-- Browser-facing reads are staff-only. Bot writes use the service-role key and bypass RLS.
create policy "Staff read tickets" on public.community_tickets for select to authenticated using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR','MODERATOR','SUPPORT']::public.volt_role[]));
create policy "Staff read suggestions" on public.community_suggestions for select to authenticated using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR','MODERATOR']::public.volt_role[]));
create policy "Staff read moderation" on public.community_moderation for select to authenticated using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR']::public.volt_role[]));
create policy "Staff read announcements" on public.community_announcements for select to authenticated using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR','MODERATOR']::public.volt_role[]));
create policy "Staff read giveaways" on public.community_giveaways for select to authenticated using (public.has_volt_role(array['OWNER','ADMIN','SENIOR_MODERATOR','MODERATOR']::public.volt_role[]));

-- Encrypted at rest by the owner-bot-config Edge Function. No browser policies.
create table if not exists public.bot_runtime_config (
  id boolean primary key default true check (id = true),
  token_ciphertext text not null,
  token_nonce text not null,
  token_tag text not null,
  token_version bigint not null default 1,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.bot_runtime_config enable row level security;

create index if not exists community_tickets_status_created_idx on public.community_tickets(status, created_at desc);
create index if not exists community_suggestions_status_created_idx on public.community_suggestions(status, created_at desc);
create index if not exists community_moderation_user_created_idx on public.community_moderation(discord_user_id, created_at desc);
