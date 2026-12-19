-- Reconstructed from the recovered route queries and docs/setup.md.
-- Do not apply to a hosted project until the schema and policies have been reviewed.

begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 100),
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.github_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  github_user_id bigint not null,
  github_username text not null,
  avatar_url text,
  encrypted_access_token text not null,
  scopes text[] not null default array[]::text[],
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now(),
  constraint ai_messages_conversation_owner_fkey
    foreign key (conversation_id, user_id)
    references public.ai_conversations (id, user_id)
    on delete cascade
);

create table if not exists public.workflow_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  repository_full_name text not null check (char_length(repository_full_name) <= 201),
  workflow_path text check (workflow_path is null or char_length(workflow_path) <= 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  repository_full_name text not null check (char_length(repository_full_name) <= 201),
  workflow_path text not null check (char_length(workflow_path) <= 180),
  action text not null check (action in ('created', 'updated', 'dispatched')),
  commit_sha text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event text not null check (char_length(event) between 1 and 160),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_credit_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  credits_remaining integer not null check (credits_remaining >= 0),
  monthly_limit integer not null check (monthly_limit between 0 and 10000),
  updated_at timestamptz not null default now(),
  check (credits_remaining <= monthly_limit)
);

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid,
  provider text not null,
  model text not null,
  request_type text not null check (request_type in ('chat', 'workflow')),
  credits_used integer not null default 1 check (credits_used > 0),
  created_at timestamptz not null default now(),
  constraint ai_usage_conversation_owner_fkey
    foreign key (conversation_id, user_id)
    references public.ai_conversations (id, user_id)
    on delete set null (conversation_id)
);

create table if not exists public.platform_settings (
  key text primary key check (key in ('default_ai_credits')),
  value jsonb not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(value) = 'number')
);

create table if not exists public.rate_limit_buckets (
  key text primary key check (char_length(key) between 1 and 300),
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0)
);

create index if not exists ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc);
create index if not exists ai_messages_user_conversation_created_idx
  on public.ai_messages (user_id, conversation_id, created_at);
create index if not exists workflow_projects_user_updated_idx
  on public.workflow_projects (user_id, updated_at desc);
create index if not exists workflow_activity_user_created_idx
  on public.workflow_activity (user_id, created_at desc);
create index if not exists audit_logs_user_created_idx
  on public.audit_logs (user_id, created_at desc);
create index if not exists ai_usage_user_created_idx
  on public.ai_usage (user_id, created_at desc);
create index if not exists ai_usage_created_idx
  on public.ai_usage (created_at desc);

insert into public.platform_settings (key, value)
values ('default_ai_credits', '20'::jsonb)
on conflict (key) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  initial_credits integer;
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(new.raw_user_meta_data ->> 'full_name', 100))
  on conflict (id) do nothing;

  select (value #>> '{}')::integer
    into initial_credits
    from public.platform_settings
   where key = 'default_ai_credits';

  initial_credits := coalesce(initial_credits, 20);

  insert into public.ai_credit_accounts (user_id, credits_remaining, monthly_limit)
  values (new.id, initial_credits, initial_credits)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

insert into public.profiles (id, full_name)
select id, left(raw_user_meta_data ->> 'full_name', 100)
  from auth.users
on conflict (id) do nothing;

insert into public.ai_credit_accounts (user_id, credits_remaining, monthly_limit)
select
  id,
  coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'default_ai_credits'), 20),
  coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'default_ai_credits'), 20)
from auth.users
on conflict (user_id) do nothing;

create or replace function public.consume_ai_credit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.ai_credit_accounts
     set credits_remaining = credits_remaining - 1,
         updated_at = clock_timestamp()
   where user_id = p_user_id
     and credits_remaining > 0;
  return found;
end;
$$;

create or replace function public.restore_ai_credit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.ai_credit_accounts
     set credits_remaining = least(monthly_limit, credits_remaining + 1),
         updated_at = clock_timestamp()
   where user_id = p_user_id;
  return found;
end;
$$;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  current_window timestamptz;
  current_count integer;
begin
  if p_key is null or char_length(p_key) not between 1 and 300
     or p_limit is null or p_limit < 1
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit parameters.';
  end if;

  current_window := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rate_limit_buckets as existing (key, window_start, request_count)
  values (p_key, current_window, 1)
  on conflict (key) do update
    set window_start = excluded.window_start,
        request_count = case
          when existing.window_start = excluded.window_start then existing.request_count + 1
          else 1
        end
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

create or replace function public.is_current_user_active()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and suspended_at is null
  );
$$;

alter table public.profiles enable row level security;
alter table public.github_connections enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.workflow_projects enable row level security;
alter table public.workflow_activity enable row level security;
alter table public.audit_logs enable row level security;
alter table public.ai_credit_accounts enable row level security;
alter table public.ai_usage enable row level security;
alter table public.platform_settings enable row level security;
alter table public.rate_limit_buckets enable row level security;

alter table public.profiles force row level security;
alter table public.github_connections force row level security;
alter table public.ai_conversations force row level security;
alter table public.ai_messages force row level security;
alter table public.workflow_projects force row level security;
alter table public.workflow_activity force row level security;
alter table public.audit_logs force row level security;
alter table public.ai_credit_accounts force row level security;
alter table public.ai_usage force row level security;
alter table public.platform_settings force row level security;
alter table public.rate_limit_buckets force row level security;

create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "ai_conversations_select_own"
  on public.ai_conversations for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "ai_messages_select_own"
  on public.ai_messages for select to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_current_user_active())
    and exists (
      select 1
        from public.ai_conversations conversation
       where conversation.id = ai_messages.conversation_id
         and conversation.user_id = (select auth.uid())
    )
  );

create policy "workflow_projects_select_own"
  on public.workflow_projects for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "workflow_activity_select_own"
  on public.workflow_activity for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "audit_logs_select_own"
  on public.audit_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "ai_credit_accounts_select_own"
  on public.ai_credit_accounts for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

create policy "ai_usage_select_own"
  on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_current_user_active()));

revoke all on table
  public.profiles,
  public.github_connections,
  public.ai_conversations,
  public.ai_messages,
  public.workflow_projects,
  public.workflow_activity,
  public.audit_logs,
  public.ai_credit_accounts,
  public.ai_usage,
  public.platform_settings,
  public.rate_limit_buckets
from public, anon, authenticated;

grant select on table
  public.profiles,
  public.ai_conversations,
  public.ai_messages,
  public.workflow_projects,
  public.workflow_activity,
  public.audit_logs,
  public.ai_credit_accounts,
  public.ai_usage
to authenticated;

grant all on table
  public.profiles,
  public.github_connections,
  public.ai_conversations,
  public.ai_messages,
  public.workflow_projects,
  public.workflow_activity,
  public.audit_logs,
  public.ai_credit_accounts,
  public.ai_usage,
  public.platform_settings,
  public.rate_limit_buckets
to service_role;

revoke all on function public.consume_ai_credit(uuid) from public, anon, authenticated;
revoke all on function public.restore_ai_credit(uuid) from public, anon, authenticated;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_credit(uuid) to service_role;
grant execute on function public.restore_ai_credit(uuid) to service_role;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
revoke all on function public.is_current_user_active() from public, anon;
grant execute on function public.is_current_user_active() to authenticated;

commit;
