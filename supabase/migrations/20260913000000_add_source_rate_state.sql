begin;

create table if not exists public.source_rate_state (
  source text primary key,
  next_allowed_at timestamptz not null default timezone('utc', now()),
  lease_token uuid,
  lease_expires_at timestamptz,
  constraint source_rate_state_source_allowed check (
    source in ('OpenAlex', 'Crossref', 'arXiv')
  )
);

revoke all on table public.source_rate_state from public;
revoke all on table public.source_rate_state from anon;
revoke all on table public.source_rate_state from authenticated;
grant all on table public.source_rate_state to service_role;

create or replace function public.claim_source_rate_slot(
  p_source text,
  p_interval_ms integer,
  p_lease_ms integer,
  p_lease_token uuid
)
returns table(acquired boolean, retry_after_ms integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  state public.source_rate_state%rowtype;
  wait_until timestamptz;
  now_at timestamptz := clock_timestamp();
begin
  if p_source not in ('OpenAlex', 'Crossref', 'arXiv')
    or p_interval_ms < 0
    or p_lease_ms <= 0
    or p_lease_token is null then
    raise exception 'invalid source rate limiter arguments'
      using errcode = '22023';
  end if;

  insert into public.source_rate_state (source)
  values (p_source)
  on conflict (source) do nothing;

  select *
  into state
  from public.source_rate_state
  where source = p_source
  for update;

  if state.lease_token is not null
    and state.lease_expires_at is not null
    and state.lease_expires_at > now_at then
    wait_until := state.lease_expires_at;
  elsif state.next_allowed_at > now_at then
    wait_until := state.next_allowed_at;
  else
    update public.source_rate_state
    set next_allowed_at = greatest(state.next_allowed_at, now_at)
      + make_interval(secs => p_interval_ms::double precision / 1000),
      lease_token = p_lease_token,
      lease_expires_at = now_at
        + make_interval(secs => p_lease_ms::double precision / 1000)
    where source = p_source;

    return query select true, 0;
    return;
  end if;

  return query
  select false,
    greatest(
      1,
      ceil(extract(epoch from (wait_until - clock_timestamp())) * 1000)::integer
    );
end;
$$;

create or replace function public.release_source_rate_slot(
  p_source text,
  p_lease_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  released boolean;
  affected integer;
begin
  update public.source_rate_state
  set lease_token = null,
      lease_expires_at = null
  where source = p_source
    and lease_token = p_lease_token;

  get diagnostics affected = row_count;
  released := affected > 0;
  return released;
end;
$$;

revoke all on function public.claim_source_rate_slot(text, integer, integer, uuid)
  from public;
revoke all on function public.claim_source_rate_slot(text, integer, integer, uuid)
  from anon, authenticated;
grant execute on function public.claim_source_rate_slot(text, integer, integer, uuid)
  to service_role;

revoke all on function public.release_source_rate_slot(text, uuid)
  from public;
revoke all on function public.release_source_rate_slot(text, uuid)
  from anon, authenticated;
grant execute on function public.release_source_rate_slot(text, uuid)
  to service_role;

commit;
