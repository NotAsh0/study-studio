create table if not exists public.study_activity_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  primary key (user_id, activity_date)
);

alter table public.study_activity_daily enable row level security;
revoke all on table public.study_activity_daily from public, anon, authenticated;

create or replace function public.record_study_activity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.study_activity_daily (user_id, activity_date)
  values (account_id, (pg_catalog.now() at time zone 'UTC')::date)
  on conflict (user_id, activity_date) do nothing;
end;
$$;

revoke all on function public.record_study_activity() from public, anon, authenticated;
grant execute on function public.record_study_activity() to authenticated;
