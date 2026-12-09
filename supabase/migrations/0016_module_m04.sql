-- PlanDon Terral: the plan of M04 (Alvos da Grande SP), the module running since 07/12/2026.
-- Its deliverables, steps, time blocks, decisions and open item, as agreed in The Sala (steps of the M04 task).
-- A function, so the loader can put it back after a reset; rows are fixed ids, so running it twice changes nothing.
-- Block hours are an estimate for Don to adjust in the app.

create function public.seed_module_m04() returns void
language plpgsql security definer set search_path = ''
as $$
declare beto text := (select id from public.person where id = 'beto');
begin
  if not exists (select 1 from public.module where code = 'M04') then return; end if;

  insert into public.deliverable (code, name, front, origin, built_date, in_use_start, in_use_end, in_use_text, in_use_confirmed, target_ritual, terral_owner, sort, module_code) values
    ('M04.1', 'Leitura antecipada do universo de alvos da Grande São Paulo', 'Alvos da Grande SP', 'modulo', '2026-12-18', '2026-12-18', '2026-12-18', '18/12/2026, na leitura com a diretoria', false, null, 'Diretoria comercial', 101, 'M04'),
    ('M04.2', 'Universo de alvos da Grande São Paulo, com mapa, régua e ordem de ataque', 'Alvos da Grande SP', 'modulo', '2026-12-30', '2027-01-04', '2027-01-29', 'Janeiro de 2027, na entrada dos dois vendedores novos', false, null, 'Diretoria comercial', 102, 'M04')
  on conflict (code) do nothing;

  insert into public.decision (code, title, date, prepared_on, status, module_code) values
    ('M04-D1', 'Recorte das 40 t: contam na praça de São Paulo ou na Grande São Paulo', '2026-12-11', '2026-12-07', 'pending', 'M04'),
    ('M04-D2', 'Régua de tier dos alvos da Grande São Paulo', '2026-12-18', '2026-12-07', 'pending', 'M04')
  on conflict (code) do nothing;

  insert into public.open_item (code, kind, text, owner_public, due, effect, status, visible_to_terral, module_code) values
    ('M04-P1', 'pendencia', 'Base de clientes da Grande São Paulo: extração dos últimos 36 meses, por item de nota, com o CNPJ e os clientes que nunca compraram', 'Terral', '2026-12-11', 'Sem a base, a leitura de 18/12 sai só com o universo público, sem separar quem já é cliente', 'open', true, 'M04')
  on conflict (code) do nothing;

  insert into public.open_item_internal (code, owner_raw) values
    ('M04-P1', 'Terral')
  on conflict (code) do nothing;

  insert into public.dependency (from_kind, from_ref, to_code) values
    ('decision', 'M04-D1', 'M04.2'),
    ('decision', 'M04-D2', 'M04.2'),
    ('open_item', 'M04-P1', 'M04.1'),
    ('open_item', 'M04-P1', 'M04.2')
  on conflict (from_kind, from_ref, to_code) do nothing;

  insert into public.task (id, sort, due, kind, front, code, description, person_id, status, module_code) values
    ('49573a6a-edfd-55e4-a3ba-35b565042e3b', 1000, '2026-12-07', 'task', 'Alvos da Grande SP', 'M04.2', 'Montar o universo pela base pública da Receita', beto, 'done', 'M04'),
    ('f9625c60-733e-5e70-822f-219c9bb2e956', 1001, '2026-12-07', 'task', 'Alvos da Grande SP', 'M04.2', 'Classificar segmento e porte e tirar duplicados', beto, 'done', 'M04'),
    ('2edfd542-0386-5575-b85a-1ca6fcb0577f', 1002, '2026-12-11', 'task', 'Alvos da Grande SP', 'M04.2', 'Auditar uma amostra do universo', beto, 'in_progress', 'M04'),
    ('e0cb0216-00a5-597a-bd9d-4d5570bd31f4', 1003, '2026-12-11', 'with_terral', 'Alvos da Grande SP', 'M04.2', 'Receber a base da Terral', beto, 'not_started', 'M04'),
    ('f84e926e-dd6b-5056-a8e1-206dfe103f37', 1004, '2026-12-11', 'with_terral', 'Alvos da Grande SP', 'M04-D1', 'Confirmar o recorte das 40 t e a régua de tier', beto, 'not_started', 'M04'),
    ('4d09fafe-a6cd-5960-960d-79e73944cb7c', 1005, '2026-12-15', 'task', 'Alvos da Grande SP', 'M04.2', 'Cruzar o universo com a base da Terral', beto, 'not_started', 'M04'),
    ('1f254b02-0ad3-5bca-a41c-a2fdd675e7d2', 1006, '2026-12-18', 'task', 'Alvos da Grande SP', 'M04.1', 'Fazer a leitura antecipada do dia 18', beto, 'in_progress', 'M04'),
    ('040eb1aa-e3a5-57ae-a46d-4b43ff1640c9', 1007, '2026-12-22', 'task', 'Alvos da Grande SP', 'M04.2', 'Calibrar o potencial e o tier dos alvos', beto, 'not_started', 'M04'),
    ('c0496bc6-61db-5bc6-a922-820df0b6ca8d', 1008, '2026-12-30', 'task', 'Alvos da Grande SP', 'M04.2', 'Fechar as 40 t, a priorização e a entrega', beto, 'not_started', 'M04')
  on conflict (id) do nothing;

  insert into public.block (id, date, week, type, front, code, description, person_id, hours, due, task_id, done, done_at, module_code) values
    ('2b14129d-01b7-5e1d-80bf-8dcc2d44245a', '2026-12-07', 'S07', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Montar o universo pela base pública da Receita', beto, 4, '2026-12-07', '49573a6a-edfd-55e4-a3ba-35b565042e3b', true, '2026-12-07 18:00:00-03', 'M04'),
    ('3970daac-58c8-5c33-b65b-598817302a02', '2026-12-07', 'S07', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Classificar segmento e porte e tirar duplicados', beto, 3, '2026-12-07', 'f9625c60-733e-5e70-822f-219c9bb2e956', true, '2026-12-07 18:00:00-03', 'M04'),
    ('d7900600-161e-53ff-b09b-e369a7adc241', '2026-12-08', 'S07', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Auditar a amostra: conferir na Receita e no mapa', beto, 2, '2026-12-11', '2edfd542-0386-5575-b85a-1ca6fcb0577f', false, null, 'M04'),
    ('d4bead91-a901-5e8e-93a1-c150cef81b96', '2026-12-09', 'S07', 'Tarefa', 'Alvos da Grande SP', 'M04.1', 'Leitura antecipada: mapa de calor e ranking de regiões com a base pública', beto, 2, '2026-12-18', '1f254b02-0ad3-5bca-a41c-a2fdd675e7d2', false, null, 'M04'),
    ('7f35fdc3-77a4-56f3-acfa-a9e5baf3c488', '2026-12-11', 'S07', 'Tarefa com a Terral', 'Alvos da Grande SP', 'M04.2', 'Receber e conferir a base da Terral', beto, 1, '2026-12-11', 'e0cb0216-00a5-597a-bd9d-4d5570bd31f4', false, null, 'M04'),
    ('717a0b5a-035c-5423-8210-9a36f6264b02', '2026-12-11', 'S07', 'Tarefa com a Terral', 'Alvos da Grande SP', 'M04-D1', 'Confirmar o recorte das 40 t e a régua de tier', beto, 1, '2026-12-11', 'f84e926e-dd6b-5056-a8e1-206dfe103f37', false, null, 'M04'),
    ('34c5acc6-82ad-5981-a06a-d7a789211606', '2026-12-14', 'S08', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Cruzar o universo com a base da Terral', beto, 3, '2026-12-15', '4d09fafe-a6cd-5960-960d-79e73944cb7c', false, null, 'M04'),
    ('a5dd9e17-d14b-5ce9-98d4-74ce6573a2d8', '2026-12-15', 'S08', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Cruzar o universo com a base da Terral', beto, 3, '2026-12-15', '4d09fafe-a6cd-5960-960d-79e73944cb7c', false, null, 'M04'),
    ('18fdaa55-1913-522c-8286-7fff74dcea00', '2026-12-17', 'S08', 'Tarefa', 'Alvos da Grande SP', 'M04.1', 'Montar a leitura antecipada', beto, 3, '2026-12-18', '1f254b02-0ad3-5bca-a41c-a2fdd675e7d2', false, null, 'M04'),
    ('06b176d5-f178-5437-8207-07bbe2dc2c34', '2026-12-18', 'S08', 'Tarefa', 'Alvos da Grande SP', 'M04.1', 'Leitura antecipada com a diretoria', beto, 1, '2026-12-18', '1f254b02-0ad3-5bca-a41c-a2fdd675e7d2', false, null, 'M04'),
    ('0aaa7e75-5d5f-5534-a92f-160f1dea5ff6', '2026-12-21', 'S09', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Calibrar o potencial e o tier dos alvos', beto, 3, '2026-12-22', '040eb1aa-e3a5-57ae-a46d-4b43ff1640c9', false, null, 'M04'),
    ('06de3c6d-9ffa-5586-a07d-c1865cf32f89', '2026-12-22', 'S09', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Calibrar o potencial e o tier dos alvos', beto, 2, '2026-12-22', '040eb1aa-e3a5-57ae-a46d-4b43ff1640c9', false, null, 'M04'),
    ('fba3beaf-412c-517e-a4b8-ecbaa1257532', '2026-12-28', 'S10', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Fechar as 40 t, a priorização e a entrega', beto, 3, '2026-12-30', 'c0496bc6-61db-5bc6-a922-820df0b6ca8d', false, null, 'M04'),
    ('ef15eb35-da6c-5df5-af40-3890cd0529c6', '2026-12-29', 'S10', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Fechar as 40 t, a priorização e a entrega', beto, 3, '2026-12-30', 'c0496bc6-61db-5bc6-a922-820df0b6ca8d', false, null, 'M04'),
    ('ea5b33ed-d9e9-5237-8bff-9db113ab62ff', '2026-12-30', 'S10', 'Tarefa', 'Alvos da Grande SP', 'M04.2', 'Fechar e enviar a entrega', beto, 2, '2026-12-30', 'c0496bc6-61db-5bc6-a922-820df0b6ca8d', false, null, 'M04')
  on conflict (id) do nothing;

  -- Not anyone's edit: no user, this transaction.
  delete from public.history where user_id is null and at = now();
end
$$;
revoke execute on function public.seed_module_m04() from public, anon, authenticated;
grant execute on function public.seed_module_m04() to service_role;

-- A database with the plan already in (production) gets M04 now; an empty one (a fresh local stack) gets it from
-- the loader, right after the plan (npm run import:load).
select public.seed_module_m04() where exists (select 1 from public.person);
