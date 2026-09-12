begin;

create table if not exists public.search_cache (
  cache_key text primary key,
  response jsonb not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  constraint search_cache_response_object check (jsonb_typeof(response) = 'object'),
  constraint search_cache_expiry_after_creation check (expires_at > created_at)
);

create index if not exists search_cache_expires_at_idx
  on public.search_cache (expires_at);

revoke all on table public.search_cache from public;
revoke all on table public.search_cache from anon;
revoke all on table public.search_cache from authenticated;
grant all on table public.search_cache to service_role;

commit;
