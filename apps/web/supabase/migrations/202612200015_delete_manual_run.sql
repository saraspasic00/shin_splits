begin;

create function public.delete_manual_run(
  p_plan_id uuid,
  p_session_id uuid,
  p_expected_revision integer
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_old public.manual_runs%rowtype;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_plan_id is null or p_session_id is null
     or p_expected_revision is null or p_expected_revision < 1 then
    raise exception 'INVALID_DELETE';
  end if;

  -- Serialize deletion with edits and other writes for this runner.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select * into v_old
  from public.manual_runs
  where user_id = v_user
    and plan_id = p_plan_id
    and session_id = p_session_id
  for update;

  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_old.revision <> p_expected_revision then raise exception 'LOG_CONFLICT'; end if;

  delete from public.manual_runs
  where id = v_old.id and user_id = v_user;

  return v_old.id;
end;
$$;

revoke all on function public.delete_manual_run(uuid,uuid,integer)
  from public, anon, authenticated;
grant execute on function public.delete_manual_run(uuid,uuid,integer)
  to authenticated;

commit;
