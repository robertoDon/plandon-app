-- PlanDon Terral: The Sala updates the PlanDon.
-- A module's work lives in a Sala room as one task (the module, e.g. "Entregar o universo de alvos da Grande SP")
-- with steps. The room's integration posts every step change here (Edge Function `sala`, signed); each step is a
-- PlanDon task: created, renamed, moved, re-dated, finished, cancelled from the Sala. Hours and blocks stay Don's.

-- Who is who in the Sala: first name there, for the task's owner.
alter table public.person add column sala_name text;
update public.person set sala_name = case id when 'beto' then 'Roberto' when 'david' then 'David' when 'lucas' then 'Lucas' end
where sala_name is null;

-- The Sala task a PlanDon row mirrors: a step (task) or the module's umbrella task (module).
alter table public.task add column sala_task_id bigint unique;
alter table public.module add column sala_task_id bigint unique;

-- What arrived from the Sala and what was done with it (Don reads it; only the function writes).
create table public.sala_event (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  evento text not null,
  sala_task_id bigint,
  result text not null,
  payload jsonb not null
);
create index sala_event_at_idx on public.sala_event (at desc);
alter table public.sala_event enable row level security;
revoke all on public.sala_event from anon;
create policy don_read on public.sala_event for select to authenticated using ((select public.app_role()) = 'don');
grant SELECT on public.sala_event to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.sala_event to service_role;

-- M04 in the Terral room: task 401 is the module, 402 to 410 its steps (as the plan in 0016).
create function public.link_module_m04_sala() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.module set sala_task_id = 401 where code = 'M04' and sala_task_id is null;
  update public.task t set sala_task_id = m.sala_id
  from (values
    ('49573a6a-edfd-55e4-a3ba-35b565042e3b'::uuid, 404), ('f9625c60-733e-5e70-822f-219c9bb2e956'::uuid, 405),
    ('2edfd542-0386-5575-b85a-1ca6fcb0577f'::uuid, 409), ('e0cb0216-00a5-597a-bd9d-4d5570bd31f4'::uuid, 402),
    ('f84e926e-dd6b-5056-a8e1-206dfe103f37'::uuid, 403), ('4d09fafe-a6cd-5960-960d-79e73944cb7c'::uuid, 406),
    ('1f254b02-0ad3-5bca-a41c-a2fdd675e7d2'::uuid, 407), ('040eb1aa-e3a5-57ae-a46d-4b43ff1640c9'::uuid, 408),
    ('c0496bc6-61db-5bc6-a922-820df0b6ca8d'::uuid, 410)) as m(task_id, sala_id)
  where t.id = m.task_id and t.sala_task_id is null
    and not exists (select 1 from public.task x where x.sala_task_id = m.sala_id);
end $$;
revoke execute on function public.link_module_m04_sala() from public, anon, authenticated;
grant execute on function public.link_module_m04_sala() to service_role;
select public.link_module_m04_sala();

-- One event from the Sala (the integration's JSON). Returns what it did, and logs it in sala_event.
-- Module: the step's parent is the module's umbrella task, else the frente starts with the module code ("M04 · ...").
-- A step whose parent is still a plain PlanDon task turns that parent into the module's umbrella.
-- Status: feita -> done; em andamento, em revisão, esperando aprovação -> in_progress; bloqueada keeps what it was;
-- no status -> not_started. Cancelled: the task leaves the plan, unless it already has hours done.
create function public.apply_sala_event(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev text := p ->> 'evento';
  d jsonb := coalesce(p -> 'dados', '{}'::jsonb);
  sid bigint := nullif(d ->> 'tarefa', '')::bigint;
  parent bigint := nullif(d ->> 'pai', '')::bigint;
  m public.module;
  t public.task;
  st text;
  due_on date := ((nullif(d ->> 'prazo', '')::timestamptz) at time zone 'America/Sao_Paulo')::date;
  who text;
  dl text;
  res text;
begin
  if ev = 'teste' then
    res := 'teste recebido';
  elsif ev not in ('tarefa_nova', 'tarefa_mudou', 'tarefa_feita') or sid is null then
    res := 'ignorado: evento sem tarefa';
  else
    select * into m from public.module where sala_task_id = sid;
    if found then
      -- the module's umbrella task: finishing it in the Sala finishes the module
      if d ->> 'estado' = 'feita' and m.status <> 'done' then
        update public.module set status = 'done' where code = m.code;
        res := 'módulo ' || m.code || ' concluído';
      else
        res := 'módulo ' || m.code || ': nada a mudar';
      end if;
    else
      select * into m from public.module where parent is not null and sala_task_id = parent;
      if not found then
        select * into m from public.module where code = substring(d ->> 'frente' from '^(M[0-9]{2})');
      end if;
      if not found then
        res := 'ignorado: sem módulo';
      else
        if parent is not null and m.sala_task_id is null then
          update public.module set sala_task_id = parent where code = m.code;
          delete from public.block b using public.task x where b.task_id = x.id and x.sala_task_id = parent and not b.done;
          delete from public.task x where x.sala_task_id = parent
            and not exists (select 1 from public.block b where b.task_id = x.id and b.done);
          update public.task set sala_task_id = null where sala_task_id = parent;
        end if;

        st := case
          when d ->> 'estado' = 'feita' then 'done'
          when d ->> 'status' in ('em_andamento', 'em_revisao', 'esperando_aprovacao') then 'in_progress'
          when d ->> 'status' = 'bloqueada' then null
          else 'not_started' end;
        select id into who from public.person
        where lower(sala_name) = lower(split_part(coalesce(d ->> 'responsavel_pessoa', ''), ' ', 1));

        select * into t from public.task where sala_task_id = sid;
        if d ->> 'estado' = 'cancelada' then
          if not found then
            res := 'cancelada: não estava no plano';
          elsif exists (select 1 from public.block b where b.task_id = t.id and b.done) then
            update public.task set sala_task_id = null where id = t.id;
            res := 'cancelada na Sala; ficou no plano porque já tem hora feita';
          else
            delete from public.block where task_id = t.id;
            delete from public.task where id = t.id;
            res := 'removida (cancelada na Sala)';
          end if;
        elsif found then
          update public.task set
            description = coalesce(nullif(d ->> 'titulo', ''), description),
            status = coalesce(st, status),
            due = coalesce(due_on, due),
            person_id = coalesce(who, person_id),
            module_code = m.code
          where id = t.id;
          res := 'atualizada';
        else
          -- a new step goes to the module's delivery (its last deliverable)
          select code into dl from public.deliverable where module_code = m.code
          order by built_date desc nulls last, sort desc limit 1;
          if dl is null then
            res := 'ignorado: ' || m.code || ' ainda não tem entrega no plano';
          else
            insert into public.task (sort, due, kind, front, code, description, person_id, status, module_code, sala_task_id)
            values ((select coalesce(max(sort), 0) + 1 from public.task), coalesce(due_on, m.due_on), 'task', m.name, dl,
              coalesce(nullif(d ->> 'titulo', ''), 'Tarefa da Sala'), who, coalesce(st, 'not_started'), m.code, sid);
            res := 'criada em ' || dl;
          end if;
        end if;
      end if;
    end if;
  end if;
  insert into public.sala_event (evento, sala_task_id, result, payload) values (coalesce(ev, '?'), sid, res, p);
  delete from public.sala_event where at < now() - interval '90 days';
  return res;
end $$;
revoke execute on function public.apply_sala_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_sala_event(jsonb) to service_role;
