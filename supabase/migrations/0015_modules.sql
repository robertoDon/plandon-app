-- PlanDon Terral: the project split into modules (the 22 of the proposal by modules, 2026-12).
-- A module is the unit the Terral contracts. Every plan row now belongs to one (module_code); the app shows only
-- the modules in scope (by default, the active ones). Today one module is active (M04); the schema allows several,
-- and module_link records how they connect (what feeds what, what must come first).

create table public.module (
  code text primary key check (code ~ '^M[0-9]{2}$'),
  name text not null,
  objective text not null,
  outcome text not null,
  terral_puts text,
  precondition text,
  block smallint not null check (block between 1 and 3),
  block_name text not null,
  level smallint,
  weeks smallint not null check (weeks > 0),
  status text not null default 'proposed' check (status in ('proposed', 'contracted', 'active', 'paused', 'done')),
  starts_on date,
  preview_on date,
  due_on date,
  sort int not null default 0
);

-- from_code feeds to_code ('feeds'), or to_code can only start after from_code ('requires', read: to requires from).
create table public.module_link (
  id uuid primary key default gen_random_uuid(),
  from_code text not null references public.module (code) on update cascade on delete cascade,
  to_code text not null references public.module (code) on update cascade on delete cascade,
  kind text not null check (kind in ('feeds', 'requires')),
  unique (from_code, to_code, kind),
  check (from_code <> to_code)
);
create index module_link_to_idx on public.module_link (to_code);

-- Every plan table gets its module. Null = a row of the plan before the modules that no module took.

alter table public.deliverable add column module_code text references public.module (code) on update cascade on delete set null;
create index deliverable_module_idx on public.deliverable (module_code);
alter table public.task add column module_code text references public.module (code) on update cascade on delete set null;
create index task_module_idx on public.task (module_code);
alter table public.block add column module_code text references public.module (code) on update cascade on delete set null;
create index block_module_idx on public.block (module_code);
alter table public.ritual add column module_code text references public.module (code) on update cascade on delete set null;
create index ritual_module_idx on public.ritual (module_code);
alter table public.decision add column module_code text references public.module (code) on update cascade on delete set null;
create index decision_module_idx on public.decision (module_code);
alter table public.open_item add column module_code text references public.module (code) on update cascade on delete set null;
create index open_item_module_idx on public.open_item (module_code);
alter table public.goal add column module_code text references public.module (code) on update cascade on delete set null;
create index goal_module_idx on public.goal (module_code);
alter table public.manual_risk add column module_code text references public.module (code) on update cascade on delete set null;
create index manual_risk_module_idx on public.manual_risk (module_code);

-- A deliverable can now come from a module, not only from the scope or the instruments of the old plan.
alter table public.deliverable drop constraint deliverable_origin_check;
alter table public.deliverable add constraint deliverable_origin_check check (origin in ('escopo2', 'instrumento', 'modulo'));

-- Security: same shape as 0002 (Don writes everything, Terral reads the catalog), grants as 0013, history as 0003.
alter table public.module enable row level security;
alter table public.module_link enable row level security;
revoke all on public.module from anon;
revoke all on public.module_link from anon;
create policy don_all on public.module for all to authenticated
  using ((select public.app_role()) = 'don') with check ((select public.app_role()) = 'don');
create policy don_all on public.module_link for all to authenticated
  using ((select public.app_role()) = 'don') with check ((select public.app_role()) = 'don');
create policy terral_read on public.module for select to authenticated using ((select public.app_role()) = 'terral');
create policy terral_read on public.module_link for select to authenticated using ((select public.app_role()) = 'terral');
grant DELETE, INSERT, SELECT, UPDATE on public.module to authenticated;
grant DELETE, INSERT, SELECT, UPDATE on public.module_link to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.module to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.module_link to service_role;
create trigger log_history after insert or update or delete on public.module for each row execute function public.log_history('code');
create trigger log_history after insert or update or delete on public.module_link for each row execute function public.log_history('id');
alter publication supabase_realtime add table public.module, public.module_link;

-- A row Don creates in the app without a module goes to the active module, when exactly one is active.
-- With several active, the app sends the module itself. Loader and migrations (no user) are left alone.
create function public.default_module_code() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v text;
begin
  if new.module_code is null and auth.uid() is not null then
    select min(code) into v from public.module where status = 'active' having count(*) = 1;
    new.module_code := v;
  end if;
  return new;
end
$$;
revoke execute on function public.default_module_code() from public, anon, authenticated;

create trigger default_module_code before insert on public.deliverable for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.task for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.block for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.ritual for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.decision for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.open_item for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.goal for each row execute function public.default_module_code();
create trigger default_module_code before insert on public.manual_risk for each row execute function public.default_module_code();

-- The catalog: the 22 modules of the proposal (fichas 12 to 35). M04 is the one contracted and running.
insert into public.module (code, name, objective, outcome, terral_puts, precondition, block, block_name, level, weeks, status, starts_on, preview_on, due_on, sort) values
  ('M01', 'Régua de mercado', 'Escrever as premissas e a régua com que o exercício 2027/2028 vai ser medido, antes de existir qualquer número de meta.', 'Premissas e régua escritas e aprovadas, com as séries de mercado levantadas. É a base sobre a qual a árvore de metas vai ser desdobrada.', 'Aprovar as premissas e a régua. Nenhuma execução.', null, 1, 'Fundação', 2, 3, 'proposed', null, null, null, 1),
  ('M02', 'Leitura de carteira', 'Fazer cada representante ver a própria carteira por praça, mix e ticket, antes de qualquer meta nova.', 'Uma leitura por representante com praça, mix e ticket, que se atualiza da base sem intervenção manual.', 'Entregar a base de vendas e a relação atualizada de representantes e carteiras. Nenhuma execução.', 'Base de vendas entregue.', 1, 'Fundação', 2, 2, 'proposed', null, null, null, 2),
  ('M03', 'Matriz de tier', 'Saber quanto cada conta Tier 1 e Tier 2 pode comprar, e quanto dessa capacidade a Terral ainda não ocupa.', 'Contas Tier 1 e Tier 2 classificadas pela régua acordada, com potencial e gap por conta e memória de cálculo que permite à Terral refazer sem a Don.', 'Acordar a régua de tier em uma sessão. Preencher o segmento das contas sem segmento no cadastro.', null, 1, 'Fundação', 2, 3, 'proposed', null, null, null, 3),
  ('M04', 'Alvos da Grande SP', 'Construir o universo de quem a Terral ainda não atende na Grande São Paulo, com régua de prioridade e carga por dono.', 'Universo de alvos da Grande São Paulo classificado por praça, CNAE e porte, com régua de tier potencial escrita e carga por dono proposta.', 'Aprovar o recorte e a régua. Nenhuma execução.', null, 1, 'Fundação', 2, 3, 'active', '2026-12-07', '2026-12-18', '2026-12-30', 4),
  ('M05', 'Inventário de marca', 'Levantar tudo o que a marca já diz hoje, dar veredito a cada ativo e ler o que a concorrência diz no mesmo espaço.', 'Inventário completo com veredito por ativo: aproveitar, ajustar ou construir. Mais a leitura comparada de concorrência por linha. É a base da frase e da grafia únicas.', 'Dar acesso aos ativos e aprovar o inventário. Nenhuma execução.', null, 1, 'Fundação', 2, 2, 'proposed', null, null, null, 5),
  ('M06', 'Requisitos de CRM', 'Escrever o que a ferramenta tem de fazer antes de a ferramenta ser escolhida.', 'Doze requisitos com obrigatoriedade e teste de piloto declarados, shortlist avaliada contra eles e piloto desenhado. A decisão de compra deixa de ser por demonstração.', 'Informar o fornecedor do Força de Vendas e a versão do SAP. Decidir a compra depois, com os requisitos na mão.', 'Fornecedor do Força de Vendas e versão do SAP informados.', 1, 'Fundação', 4, 3, 'proposed', null, null, null, 6),
  ('M07', 'Alertas operacionais', 'Reagir ao desvio antes do fechamento do mês, com nove alertas que dizem quem age, em quanto tempo e o quê.', 'Nove alertas especificados com gatilho, regra, dado de origem, dono, prazo de reação, ação padrão e rito de destino, prontos para construção no BI.', 'Validar a especificação. Dirigir o desenvolvedor do BI, já contratado, e calibrar os gatilhos. Isso é adoção, não condição do aceite.', 'Acesso às bases e às regras de negócio.', 1, 'Fundação', 5, 3, 'proposed', null, null, null, 7),
  ('M08', 'Lançamento interno', 'Devolver a quem foi ouvido o que o diagnóstico encontrou, e abrir o projeto com a mesma leitura para os três públicos.', 'Lideranças, liderados e representantes com a mesma leitura do diagnóstico, do que o plano propõe e do que se espera de cada posição.', 'Convocar os três públicos pela diretoria e produzir o registro de presença.', 'Data a combinar. O marco de 23 e 24/11/2026 venceu.', 2, 'Construção com a casa', 5, 2, 'proposed', null, null, null, 8),
  ('M09', 'Escuta de clientes', 'Ouvir de doze a quinze clientes para fechar as hipóteses que o diagnóstico abriu e não pôde validar.', 'De doze a quinze conversas sintetizadas em base agregada, com cada hipótese marcada confirmada, refutada ou em aberto, e o atributo que sustenta o preço identificado.', 'Indicar os clientes nos três perfis e abrir a porta. A Don conduz as conversas.', 'Indicação dos clientes.', 2, 'Construção com a casa', 5, 4, 'proposed', null, null, null, 9),
  ('M10', 'Matriz de contribuição', 'Fazer o resultado comercial virar responsabilidade compartilhada, com um indicador por área e uma régua de reação.', 'Oito indicadores validados, um por área, com régua, fonte, frequência e dono proposto por posição, prontos para o bloco 3 da reunião de resultado.', 'As oito lideranças na conversa de validação. Nomear os donos e apurar o dado depois.', null, 2, 'Construção com a casa', 3, 3, 'proposed', null, null, null, 10),
  ('M11', 'Jornada interáreas', 'Nomear dono e prazo nas fronteiras entre áreas, onde hoje vale quem chega primeiro.', 'Onze momentos da jornada mapeados e nove eventos com prazo acordado, regra de escalonamento e indicador, ou a divergência registrada com a posição de cada área.', 'As oito lideranças nas sessões de acordo. Assinar a matriz e cumprir os prazos acordados.', null, 2, 'Construção com a casa', 3, 3, 'proposed', null, null, null, 11),
  ('M12', 'Potencial por conta', 'Transformar o potencial estimado em plano por conta e em conversa com o representante.', 'Potencial calculado por conta com premissas declaradas, plano por conta escrito e roteiro de conversa pronto para o fórum do canal.', 'Validar os parâmetros de share of wallet por segmento. Sem eles o método não calcula.', null, 2, 'Construção com a casa', 2, 2, 'proposed', null, null, null, 12),
  ('M13', 'Lista de alvos', 'Fechar a lista de alvos cruzando o universo externo com a carteira, com atualização automática.', 'Lista de alvos operável, priorizada, com carga por dono e rotina que se atualiza das fontes declaradas sem intervenção manual.', 'Entregar base e cadastro. Os donos de conta preenchem depois os campos que dependem de visita.', null, 2, 'Construção com a casa', 4, 1, 'proposed', null, null, null, 13),
  ('M14', 'Playbook comercial', 'Pôr em padrão escrito o que hoje só existe na prática de quem vende.', 'Playbook versão 1 com as fichas de ICP, as treze etapas do funil descritas, caderno de objeções com prova e seis políticas comerciais, pronto para a operação e para a primeira turma.', 'Quem vende disponível para as sessões de construção. Parecer jurídico sobre canal indireto. Decisão sobre o quarto ICP. Validar o playbook.', null, 2, 'Construção com a casa', 5, 4, 'proposed', null, null, null, 14),
  ('M15', 'Plataforma de marca', 'Dizer uma coisa só, do mesmo jeito, em todos os pontos de contato, e ancorar a promessa no que o cliente confirmou.', 'Plano de marca do exercício com frase e grafia únicas, promessa validada pela escuta, linha editorial, calendário de doze meses e o capítulo das três lojas.', 'Responsável por marketing nomeado e disponível. Diretoria aprova as diretrizes e decide o plano.', null, 2, 'Construção com a casa', 3, 3, 'proposed', null, null, null, 15),
  ('M16', 'Plano do exercício', 'Chegar a abril de 2027 com a meta desdobrada, com dono por posição e com capacidade dimensionada.', 'Plano do exercício em versão para aprovação, com premissas, árvore de metas com dono por posição, dimensionamento de capacidade e marcos não numéricos datados.', 'Decidir o modelo de meta. Preencher os valores das metas. Aprovar e comunicar às áreas.', null, 3, 'O plano e a instalação', 1, 6, 'proposed', null, null, null, 16),
  ('M17', 'Material de ataque', 'Pôr a prova na mão de quem vende, com uma peça por perfil e um kit de prova.', 'Conteúdo e argumento de cinco famílias de peça, com especificação de estrutura por peça, pronto para a produção gráfica da Terral.', 'Confirmar a capacidade de produção gráfica. Produzir arte e arquivo final, reproduzir e distribuir.', null, 3, 'O plano e a instalação', 3, 3, 'proposed', null, null, null, 17),
  ('M18', 'Painel de indicadores', 'Uma leitura comum do resultado comercial em uma página, que dispense a montagem manual todo mês.', 'Cockpit especificado em cinco blocos com dezesseis indicadores, cada um com regra, fonte, frequência e ponto de partida, pronto para construção no BI.', 'Validar a especificação. Contratar a fonte externa dos três indicadores que dependem dela. Construir no BI e ler o painel no rito mensal.', null, 3, 'O plano e a instalação', 4, 2, 'proposed', null, null, null, 18),
  ('M19', 'Arquitetura do funil', 'Fazer o funil existir como registro, e não só como desenho.', 'As etapas com gatilho de passagem, dono e dado obrigatório, e regra de registro acordada com quem vende. O funil passa a existir como registro.', 'Quem vende acorda a regra de registro. A compra, o piloto e a implantação são da Terral.', null, 3, 'O plano e a instalação', 5, 2, 'proposed', null, null, null, 19),
  ('M20', 'Televendas', 'Deixar a venda interna atuar sobre a carteira sem conflito com o representante.', 'Política de atuação conjunta escrita e piloto definido: escopo, carteira, duração, medição e critério, com material pronto para o fórum do canal.', 'Fornecer o parecer jurídico sobre televendas em carteira. Decidir e executar o piloto. Negociar com cada representante.', null, 3, 'O plano e a instalação', 2, 4, 'proposed', null, null, null, 20),
  ('M21', 'Onboarding e rampagem', 'Encurtar o tempo entre a entrada de alguém no time comercial e a primeira venda, e impedir entrada antes de a trilha existir.', 'Trilha com onze módulos, material, avaliação por módulo, marcos de 30, 60 e 90 dias e guia de aplicação, mais a sequência que amarra cada contratação à prontidão da trilha.', 'Convocar e conduzir as turmas a partir da entrega. Verificar o checklist antes de cada entrada.', null, 3, 'O plano e a instalação', 3, 4, 'proposed', null, null, null, 21),
  ('M22', 'Capacitação', 'Fazer lideranças e equipes saberem como a Terral ganha dinheiro, qual é a meta e como a sua área interfere no resultado.', 'Seis módulos com conteúdo, material e avaliação, duas turmas conduzidas e lideranças reportando no rito de resultado seguinte.', 'Liberar a agenda das lideranças e equipes com um mês de antecedência, garantir presença e produzir o registro.', null, 3, 'O plano e a instalação', 5, 3, 'proposed', null, null, null, 22)
on conflict (code) do nothing;

insert into public.module_link (from_code, to_code, kind) values
  ('M01', 'M16', 'feeds'),
  ('M01', 'M18', 'feeds'),
  ('M02', 'M03', 'feeds'),
  ('M02', 'M12', 'feeds'),
  ('M02', 'M13', 'feeds'),
  ('M02', 'M20', 'feeds'),
  ('M03', 'M12', 'feeds'),
  ('M03', 'M13', 'feeds'),
  ('M03', 'M16', 'feeds'),
  ('M02', 'M03', 'requires'),
  ('M04', 'M13', 'feeds'),
  ('M04', 'M16', 'feeds'),
  ('M05', 'M15', 'feeds'),
  ('M05', 'M17', 'feeds'),
  ('M06', 'M19', 'feeds'),
  ('M07', 'M18', 'feeds'),
  ('M09', 'M14', 'feeds'),
  ('M09', 'M15', 'feeds'),
  ('M10', 'M16', 'feeds'),
  ('M10', 'M18', 'feeds'),
  ('M10', 'M22', 'feeds'),
  ('M08', 'M10', 'requires'),
  ('M11', 'M16', 'feeds'),
  ('M11', 'M22', 'feeds'),
  ('M08', 'M11', 'requires'),
  ('M12', 'M16', 'feeds'),
  ('M02', 'M12', 'requires'),
  ('M03', 'M12', 'requires'),
  ('M13', 'M16', 'feeds'),
  ('M02', 'M13', 'requires'),
  ('M04', 'M13', 'requires'),
  ('M14', 'M17', 'feeds'),
  ('M14', 'M19', 'feeds'),
  ('M14', 'M21', 'feeds'),
  ('M09', 'M14', 'requires'),
  ('M15', 'M16', 'feeds'),
  ('M15', 'M17', 'feeds'),
  ('M05', 'M15', 'requires'),
  ('M09', 'M15', 'requires'),
  ('M01', 'M16', 'requires'),
  ('M14', 'M17', 'requires'),
  ('M15', 'M17', 'requires'),
  ('M01', 'M18', 'requires'),
  ('M07', 'M18', 'requires'),
  ('M10', 'M18', 'requires'),
  ('M06', 'M19', 'requires'),
  ('M14', 'M19', 'requires'),
  ('M02', 'M20', 'requires'),
  ('M14', 'M21', 'requires'),
  ('M10', 'M22', 'requires'),
  ('M11', 'M22', 'requires')
on conflict (from_code, to_code, kind) do nothing;

-- The plan before the modules: each deliverable goes to the module that took it over in the proposal, and the
-- rest follows its deliverable (tasks and blocks by code or task, decisions and open items by dependency,
-- risks by link). The goal tree is the plan of the exercise. What no module took keeps module_code null.
create function public.assign_legacy_modules() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.deliverable d set module_code = m.module
  from (values ('3.12', 'M08'), ('I2', 'M02'), ('3.1', 'M03'), ('3.8', 'M07'), ('3.9', 'M10'), ('3.10', 'M18'), ('3.11', 'M11'), ('3.2', 'M09'), ('3.3', 'M14'), ('I1', 'M13'), ('3.7', 'M17'), ('I5', 'M12'), ('3.14', 'M16'), ('3.6', 'M15'), ('I3', 'M20'), ('3.13', 'M22'), ('I4', 'M21'), ('3.4', 'M19'), ('3.5', 'M21')) as m(code, module)
  where d.code = m.code and d.module_code is null and exists (select 1 from public.module where code = m.module);

  update public.task t set module_code = d.module_code from public.deliverable d
  where t.code = d.code and t.module_code is null and d.module_code is not null;

  update public.decision x set module_code = s.module_code
  from (
    select distinct on (dep.from_ref) dep.from_ref, d.module_code
    from public.dependency dep join public.deliverable d on d.code = dep.to_code
    where dep.from_kind = 'decision' and d.module_code is not null
    order by dep.from_ref, dep.suggested, d.sort
  ) s
  where x.code = s.from_ref and x.module_code is null;

  update public.open_item x set module_code = s.module_code
  from (
    select distinct on (dep.from_ref) dep.from_ref, d.module_code
    from public.dependency dep join public.deliverable d on d.code = dep.to_code
    where dep.from_kind = 'open_item' and d.module_code is not null
    order by dep.from_ref, dep.suggested, d.sort
  ) s
  where x.code = s.from_ref and x.module_code is null;

  update public.task t set module_code = x.module_code from public.decision x
  where t.code = x.code and t.module_code is null and x.module_code is not null;

  update public.block b set module_code = t.module_code from public.task t
  where b.task_id = t.id and b.module_code is null and t.module_code is not null;
  update public.block b set module_code = d.module_code from public.deliverable d
  where b.code = d.code and b.module_code is null and d.module_code is not null;
  update public.block b set module_code = x.module_code from public.decision x
  where b.code = x.code and b.module_code is null and x.module_code is not null;

  update public.goal set module_code = 'M16'
  where module_code is null and exists (select 1 from public.module where code = 'M16');

  update public.manual_risk r set module_code = s.module_code
  from (
    select distinct on (r2.id) r2.id, d.module_code
    from public.manual_risk r2 join public.deliverable d on d.code = any (r2.links)
    where d.module_code is not null
    order by r2.id, d.sort
  ) s
  where r.id = s.id and r.module_code is null;

  -- Not anyone's edit: no user, this transaction.
  delete from public.history where user_id is null and at = now();
end
$$;
revoke execute on function public.assign_legacy_modules() from public, anon, authenticated;
grant execute on function public.assign_legacy_modules() to service_role;

select public.assign_legacy_modules();

-- This migration is not anyone's edit: drop the history its seed and backfill wrote (no user, this transaction).
delete from public.history where user_id is null and at = now();
