begin;

create table public.manual_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  session_id uuid not null,
  completed_on date not null check (completed_on >= date '1900-01-01'),
  actual_minutes integer not null check (actual_minutes between 1 and 1440),
  perceived_effort integer check (perceived_effort between 1 and 10),
  note text not null default '' check (char_length(note) <= 1000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_id, session_id)
);

create index manual_runs_user_date_idx
  on public.manual_runs(user_id, completed_on desc);

alter table public.manual_runs enable row level security;
revoke all on public.manual_runs from public, anon, authenticated;
grant select on public.manual_runs to authenticated;

create policy "Read own manual runs" on public.manual_runs
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.save_manual_run(
  p_plan_id uuid,
  p_session_id uuid,
  p_expected_revision integer,
  p_actual_minutes integer,
  p_perceived_effort integer,
  p_note text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Amsterdam')::date;
  v_plan jsonb;
  v_session jsonb;
  v_date date;
  v_old public.manual_runs%rowtype;
  v_saved public.manual_runs%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_plan_id is null or p_session_id is null
     or p_expected_revision is null or p_expected_revision < 0
     or p_actual_minutes is null or p_actual_minutes not between 1 and 1440
     or (p_perceived_effort is not null and p_perceived_effort not between 1 and 10)
     or char_length(v_note) > 1000
  then raise exception 'INVALID_RUN'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select plan into v_plan from public.training_plans
    where id = p_plan_id and user_id = v_user for update;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;

  select value into v_session
    from jsonb_array_elements(v_plan->'sessions')
    where value->>'id' = p_session_id::text;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;
  if v_session->>'kind' is distinct from 'rest' then
    raise exception 'SESSION_NOT_REST';
  end if;

  v_date := (v_session->>'date')::date;
  if v_date is null or v_date > v_today then raise exception 'FUTURE_RUN'; end if;

  select * into v_old from public.manual_runs
    where user_id = v_user and plan_id = p_plan_id and session_id = p_session_id
    for update;

  if found then
    if v_old.actual_minutes = p_actual_minutes
       and v_old.perceived_effort is not distinct from p_perceived_effort
       and v_old.note = v_note
    then
      return to_jsonb(v_old);
    end if;
    if v_old.revision <> p_expected_revision then raise exception 'LOG_CONFLICT'; end if;

    update public.manual_runs set
      completed_on = v_date,
      actual_minutes = p_actual_minutes,
      perceived_effort = p_perceived_effort,
      note = v_note,
      revision = revision + 1,
      updated_at = clock_timestamp()
    where id = v_old.id and user_id = v_user
    returning * into v_saved;
  else
    if p_expected_revision <> 0 then raise exception 'LOG_CONFLICT'; end if;
    insert into public.manual_runs (
      user_id, plan_id, session_id, completed_on,
      actual_minutes, perceived_effort, note
    ) values (
      v_user, p_plan_id, p_session_id, v_date,
      p_actual_minutes, p_perceived_effort, v_note
    ) returning * into v_saved;
  end if;

  return to_jsonb(v_saved);
end;
$$;

revoke all on function public.save_manual_run(uuid,uuid,integer,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.save_manual_run(uuid,uuid,integer,integer,integer,text)
  to authenticated;

commit;
