-- Prevent API roles from invoking this SECURITY DEFINER maintenance function.
-- Its existing database-owned trigger continues to run as the function owner.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
