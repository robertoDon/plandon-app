-- PlanDon Terral: the Sala keeps the PlanDon up to date on its own, in two more ways.
-- 1. A task with no module of its own (no parent module task, no "Mxx ·" frente) goes to the room's active module.
--    Before, it was dropped ("ignorado: sem módulo"): tasks born from a card, loose ends turned into tasks and
--    one-off asks never reached the plan, and someone had to link them by hand.
-- 2. A card approved in the room becomes a decided decision of that module (event `decisao`, which the room's
--    integration now sends too). Declined cards are only logged. One decision per card (sala_proposta).
-- The rule for "the room's active module": module.sala_room = the event's room and status = 'active', exactly one.
-- With none or more than one, the event is logged and nothing is guessed.

alter table public.module add column if not exists sala_room uuid;
update public.module set sala_room = '54b6310a-907e-49f9-aaa6-eb04a1117017' where code = 'M04' and sala_room is null;

alter table public.decision add column if not exists sala_proposta bigint unique;

create or replace function public.apply_sala_event(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev text := p ->> 'evento';
  d jsonb := coalesce(p -> 'dados', '{}'::jsonb);
  room text := nullif(p -> 'sala' ->> 'id', '');
  sid bigint := nullif(d ->> 'tarefa', '')::bigint;
  parent bigint := nullif(d ->> 'pai', '')::bigint;
  m public.module;
  t public.task;
  st text;
  due_on date := ((nullif(d ->> 'prazo', '')::timestamptz) at time zone 'America/Sao_Paulo')::date;
  on_day date := ((coalesce(nullif(p ->> 'em', ''), now()::text)::timestamptz) at time zone 'America/Sao_Paulo')::date;
  who text;
  dl text;
  res text;
  how text := '';
  n int;
  txt text;
  q text;
  choice text;
  code_ text;
begin
  if ev = 'teste' then
    res := 'teste recebido';

  elsif ev = 'decisao' then
    -- an approved card becomes a decided decision of the room's active module
    select count(*) into n from public.module where sala_room::text = room and status = 'active';
    if n = 1 then
      select * into m from public.module where sala_room::text = room and status = 'active';
    end if;
    if d ->> 'estado' is distinct from 'aprovada' then
      res := 'decisão recusada: nada a registrar';
    elsif nullif(d ->> 'proposta', '') is null then
      res := 'ignorado: decisão sem cartão';
    elsif exists (select 1 from public.decision where sala_proposta = (d ->> 'proposta')::bigint) then
      res := 'decisão já registrada';
    elsif n <> 1 then
      res := 'ignorado: decisão sem módulo ativo na sala';
    else
      -- pergunta e escolha vêm em dados quando a Sala manda; senão, saem do texto:
      -- "✅ Nome aprovou em "Sala": <texto do cartão> · "<o que foi escolhido>""
      txt := coalesce(p ->> 'texto', '');
      q := btrim(substring(txt from '": (.*)$'));
      choice := nullif(btrim(substring(q from ' · "(.*)"$')), '');
      q := btrim(regexp_replace(q, ' · ".*"$', ''));
      choice := nullif(btrim(regexp_replace(coalesce(choice, ''), '^(Escolhida|Escolhido|Escolheu):\s*', '')), '');
      choice := nullif(btrim(choice, '"“”. '), '');
      -- title: the card's question when it has one, else its first sentence
      q := coalesce(nullif(substring(q from '([^.!?]*\?)'), ''), nullif(substring(q from '^([^.!?]*[.!?])'), ''), q);
      q := coalesce(nullif(btrim(d ->> 'pergunta'), ''), q);
      choice := coalesce(nullif(btrim(d ->> 'escolha'), ''), choice);
      select m.code || '-D' || (coalesce(max(nullif(substring(x.code from '-D([0-9]+)$'), '')::int), 0) + 1)
        into code_ from public.decision x where x.module_code = m.code;
      insert into public.decision (code, title, date, prepared_on, status, outcome, decided_by, decided_at, module_code, sala_proposta)
      values (code_, left(coalesce(nullif(q, ''), 'Decisão na Sala'), 300), on_day, on_day, 'decided',
              coalesce(choice, 'Aprovada na Sala, cartão ' || (d ->> 'proposta')), nullif(d ->> 'decidida_por', ''), on_day, m.code,
              (d ->> 'proposta')::bigint);
      res := 'decisão ' || code_ || ' registrada';
    end if;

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
        -- no module of its own: the room's active module, when there is exactly one
        select count(*) into n from public.module where sala_room::text = room and status = 'active';
        if n = 1 then
          select * into m from public.module where sala_room::text = room and status = 'active';
          how := ' (módulo ativo da sala)';
        end if;
      end if;
      if m.code is null then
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
          res := 'atualizada' || how;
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
            res := 'criada em ' || dl || how;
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
