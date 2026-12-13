alter table public.study_activity_daily
  alter column activity_date set default ((pg_catalog.now() at time zone 'UTC')::date);

grant insert (user_id) on table public.study_activity_daily to authenticated;
create policy "Insert own daily activity" on public.study_activity_daily
  for insert to authenticated with check ((select auth.uid()) = user_id);

create or replace function public.record_study_activity()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.study_activity_daily (user_id)
  values (account_id)
  on conflict do nothing;
end;
$$;

revoke all on function public.record_study_activity() from public, anon, authenticated;
grant execute on function public.record_study_activity() to authenticated;
