-- INSTALAÇÃO COMPLETA DO BANCO (gerado de supabase/migrations: 0001_estrutura.sql, 0002_permissoes.sql, 0003_presenca_treinamentos.sql, 0004_rotina_do_time.sql, 0005_prospeccao_reunioes_vendas.sql, 0006_metas_alertas.sql, 0007_gestao_lider.sql, 0008_gestao_semanal.sql, 0009_operacao_colaborador.sql, 0010_canais_metas_painel.sql, 0011_agenda_interna.sql, 0012_varias_operacoes.sql, 0013_sugestao_semana.sql, 0014_meta_semanal.sql, 0015_metas_sdr.sql, 0016_kanban.sql, 0017_funcao_sdr_closer.sql, 0018_papel_por_operacao.sql, 0019_inside_sales.sql, 0020_reunioes_em_lote.sql, 0021_painel_so_time.sql)
-- Use num projeto NOVO: cole tudo no SQL Editor e clique em Run.
-- Num projeto que já tem as migrações anteriores, rode só os arquivos novos da pasta migrations.

-- ===== 0001_estrutura.sql =====
-- =====================================================================
-- Central de Comando Comercial — estrutura do banco (etapa 1)
-- Rode este arquivo inteiro no SQL Editor do Supabase (ou via supabase db push).
-- =====================================================================

-- gen_random_uuid() é nativo do Postgres 13+ (Supabase usa 15+), sem extensão.

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.funcao as enum ('sdr','closer','vendedor','supervisor','gestor');
create type public.nivel_acesso as enum ('gestor','supervisor','colaborador');
create type public.status_presenca as enum ('presente','ausente','atrasado','justificada','folga');
create type public.status_treinamento as enum ('planejado','realizado','cancelado');
create type public.presenca_treinamento as enum ('pendente','presente','ausente','justificado');
create type public.status_reuniao as enum ('agendada','confirmada','realizada','no_show','cancelada','remarcada');
create type public.resultado_reuniao as enum ('pendente','em_negociacao','proposta_enviada','venda','perdida','sem_fit');
create type public.tipo_registro_lider as enum ('feedback','reconhecimento','ponto_melhoria','advertencia','plano_acao','pdi');
create type public.status_registro as enum ('aberto','em_andamento','concluido','cancelado');
create type public.escopo_meta as enum ('geral','funcao','equipe','individual');
create type public.periodo_meta as enum ('diaria','semanal','mensal');

-- Métricas que podem ter meta (usadas por metas e pelas funções de cálculo)
create or replace function public.metricas_validas() returns text[]
language sql immutable as $$
  select array['prospeccoes','ligacoes','ligacoes_atendidas','mensagens','contatos_efetivos',
               'leads_trabalhados','leads_qualificados','reunioes_agendadas','reunioes_confirmadas',
               'reunioes_realizadas','propostas','vendas','faturamento']
$$;

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table public.equipes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  supervisor_id uuid,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index equipes_nome_uk on public.equipes (lower(trim(nome)));

create table public.colaboradores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  nome_completo text not null check (length(trim(nome_completo)) between 3 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefone text,
  cargo text check (cargo is null or length(cargo) <= 80),
  funcao public.funcao not null,
  nivel_acesso public.nivel_acesso not null default 'colaborador',
  data_admissao date check (data_admissao is null or data_admissao <= current_date + 365),
  equipe_id uuid references public.equipes(id) on delete set null,
  supervisor_id uuid references public.colaboradores(id) on delete set null,
  ativo boolean not null default true,
  id_externo text,
  origem_externa text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (supervisor_id is null or supervisor_id <> id)
);
create unique index colaboradores_email_uk on public.colaboradores (lower(email)) where email is not null;
create index colaboradores_equipe_idx on public.colaboradores (equipe_id);
create index colaboradores_supervisor_idx on public.colaboradores (supervisor_id);

alter table public.equipes
  add constraint equipes_supervisor_fk foreign key (supervisor_id) references public.colaboradores(id) on delete set null;

create table public.presencas (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  data date not null,
  status public.status_presenca not null,
  hora_entrada time,
  hora_saida time,
  justificativa text,
  observacoes_gestor text,
  registrado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (colaborador_id, data),
  check (hora_saida is null or hora_entrada is null or hora_saida > hora_entrada),
  check (status <> 'justificada' or length(trim(coalesce(justificativa,''))) > 0),
  check (status not in ('ausente','justificada','folga') or (hora_entrada is null and hora_saida is null))
);
create index presencas_data_idx on public.presencas (data);

create table public.treinamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 3 and 120),
  tema text,
  inicio timestamptz not null,
  fim timestamptz,
  responsavel_id uuid references public.colaboradores(id) on delete set null,
  responsavel_nome text,
  status public.status_treinamento not null default 'planejado',
  observacoes text,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim is null or fim > inicio)
);
create index treinamentos_inicio_idx on public.treinamentos (inicio);

create table public.treinamento_participantes (
  treinamento_id uuid not null references public.treinamentos(id) on delete cascade,
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  obrigatorio boolean not null default true,
  presenca public.presenca_treinamento not null default 'pendente',
  nota numeric(4,2) check (nota is null or nota between 0 and 10),
  aproveitamento text check (aproveitamento is null or aproveitamento in ('insuficiente','regular','bom','excelente')),
  observacoes text,
  atualizado_em timestamptz not null default now(),
  primary key (treinamento_id, colaborador_id)
);
create index tp_colaborador_idx on public.treinamento_participantes (colaborador_id);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  ativo boolean not null default true,
  id_externo text,
  origem_externa text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index clientes_nome_uk on public.clientes (lower(trim(nome)));

create table public.atividades_diarias (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  data date not null check (data <= current_date + 1),
  cliente_id uuid references public.clientes(id) on delete set null,
  prospeccoes int not null default 0 check (prospeccoes >= 0),
  ligacoes int not null default 0 check (ligacoes >= 0),
  ligacoes_atendidas int not null default 0 check (ligacoes_atendidas >= 0),
  mensagens int not null default 0 check (mensagens >= 0),
  contatos_efetivos int not null default 0 check (contatos_efetivos >= 0),
  leads_trabalhados int not null default 0 check (leads_trabalhados >= 0),
  leads_qualificados int not null default 0 check (leads_qualificados >= 0),
  observacoes text,
  registrado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (ligacoes_atendidas <= ligacoes),
  check (leads_qualificados <= leads_trabalhados)
);
create unique index atividades_uk on public.atividades_diarias
  (colaborador_id, data, coalesce(cliente_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index atividades_data_idx on public.atividades_diarias (data);

create table public.motivos_perda (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  ativo boolean not null default true
);
create unique index motivos_perda_uk on public.motivos_perda (lower(trim(nome)));

create table public.reunioes (
  id uuid primary key default gen_random_uuid(),
  lead_nome text not null check (length(trim(lead_nome)) between 2 and 120),
  empresa text,
  lead_email text check (lead_email is null or lead_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  lead_telefone text,
  cliente_id uuid references public.clientes(id) on delete set null,
  sdr_id uuid references public.colaboradores(id) on delete set null,
  closer_id uuid references public.colaboradores(id) on delete set null,
  agendada_em date not null default current_date,
  data_hora timestamptz not null,
  status public.status_reuniao not null default 'agendada',
  resultado public.resultado_reuniao not null default 'pendente',
  proposta_enviada boolean not null default false,
  valor numeric(14,2) check (valor is null or valor >= 0),
  motivo_perda_id uuid references public.motivos_perda(id) on delete set null,
  reuniao_origem_id uuid references public.reunioes(id) on delete set null,
  observacoes text,
  id_externo text,
  origem_externa text,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (sdr_id is not null or closer_id is not null),
  check (resultado <> 'venda' or (status = 'realizada' and coalesce(valor,0) > 0)),
  check (resultado <> 'perdida' or motivo_perda_id is not null),
  check (resultado = 'pendente' or status = 'realizada')
);
create index reunioes_data_idx on public.reunioes (data_hora);
create index reunioes_agendada_idx on public.reunioes (agendada_em);
create index reunioes_sdr_idx on public.reunioes (sdr_id);
create index reunioes_closer_idx on public.reunioes (closer_id);
create unique index reunioes_externo_uk on public.reunioes (origem_externa, id_externo) where id_externo is not null;

create table public.metas (
  id uuid primary key default gen_random_uuid(),
  escopo public.escopo_meta not null,
  colaborador_id uuid references public.colaboradores(id) on delete cascade,
  equipe_id uuid references public.equipes(id) on delete cascade,
  funcao public.funcao,
  periodo public.periodo_meta not null,
  metrica text not null check (metrica = any (public.metricas_validas())),
  valor numeric(14,2) not null check (valor > 0),
  vigencia_inicio date not null default date_trunc('month', current_date)::date,
  vigencia_fim date,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (vigencia_fim is null or vigencia_fim >= vigencia_inicio),
  check (
    (escopo = 'geral'      and colaborador_id is null and equipe_id is null and funcao is null) or
    (escopo = 'funcao'     and colaborador_id is null and equipe_id is null and funcao is not null) or
    (escopo = 'equipe'     and colaborador_id is null and equipe_id is not null) or
    (escopo = 'individual' and colaborador_id is not null and equipe_id is null and funcao is null)
  )
);

create table public.registros_lider (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  tipo public.tipo_registro_lider not null,
  titulo text not null check (length(trim(titulo)) between 3 and 160),
  descricao text,
  prazo date,
  status public.status_registro not null default 'aberto',
  visivel_colaborador boolean not null default true,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz,
  check (tipo not in ('plano_acao','pdi') or prazo is not null)
);
create index registros_lider_colab_idx on public.registros_lider (colaborador_id);

create table public.registros_lider_historico (
  id uuid primary key default gen_random_uuid(),
  registro_id uuid not null references public.registros_lider(id) on delete cascade,
  nota text not null check (length(trim(nota)) > 0),
  status_novo public.status_registro,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.integracoes (
  id uuid primary key default gen_random_uuid(),
  provedor text not null,
  ativo boolean not null default false,
  configuracao jsonb not null default '{}'::jsonb,   -- nunca guarde chaves de API aqui
  ultima_sincronizacao timestamptz,
  criado_em timestamptz not null default now()
);

create table public.auditoria (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id text,
  acao text not null,
  usuario_id uuid,
  dados_antigos jsonb,
  dados_novos jsonb,
  em timestamptz not null default now()
);
create index auditoria_tabela_idx on public.auditoria (tabela, registro_id);

-- ---------------------------------------------------------------------
-- Funções de identidade e permissão (usadas pelo RLS)
-- ---------------------------------------------------------------------
create or replace function public.meu_colaborador_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.colaboradores where user_id = auth.uid() and ativo
$$;

create or replace function public.meu_nivel() returns public.nivel_acesso
language sql stable security definer set search_path = public as $$
  select nivel_acesso from public.colaboradores where user_id = auth.uid() and ativo
$$;

create or replace function public.eh_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_nivel() = 'gestor', false)
$$;

create or replace function public.eh_lider() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_nivel() in ('gestor','supervisor'), false)
$$;

-- Colaboradores que o usuário atual pode VER
create or replace function public.pode_ver(p_colaborador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_colaborador is null then false
    when public.meu_nivel() = 'gestor' then true
    when public.meu_nivel() = 'supervisor' then
      p_colaborador = public.meu_colaborador_id()
      or exists (
        select 1 from public.colaboradores c
        where c.id = p_colaborador
          and (c.supervisor_id = public.meu_colaborador_id()
               or c.equipe_id in (select e.id from public.equipes e where e.supervisor_id = public.meu_colaborador_id()))
      )
    when public.meu_nivel() = 'colaborador' then p_colaborador = public.meu_colaborador_id()
    else false
  end
$$;

-- Colaboradores que o usuário atual pode GERIR (lançar presença, registros do líder etc.)
create or replace function public.pode_gerir(p_colaborador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.meu_nivel() = 'gestor' then true
    when public.meu_nivel() = 'supervisor' then
      p_colaborador <> public.meu_colaborador_id() and public.pode_ver(p_colaborador)
    else false
  end
$$;

-- ---------------------------------------------------------------------
-- Gatilhos: atualizado_em, auditoria, cadastro por convite, último gestor
-- ---------------------------------------------------------------------
create or replace function public.tg_atualizado_em() returns trigger
language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['equipes','colaboradores','presencas','treinamentos','treinamento_participantes',
                           'clientes','atividades_diarias','reunioes','metas','registros_lider']
  loop
    execute format('create trigger %I_atualizado before update on public.%I for each row execute function public.tg_atualizado_em()', t, t);
  end loop;
end $$;

create or replace function public.tg_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce(
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
    case when tg_op = 'DELETE' then (to_jsonb(old) ->> 'treinamento_id') || ':' || (to_jsonb(old) ->> 'colaborador_id')
         else (to_jsonb(new) ->> 'treinamento_id') || ':' || (to_jsonb(new) ->> 'colaborador_id') end);
  insert into public.auditoria (tabela, registro_id, acao, usuario_id, dados_antigos, dados_novos)
  values (tg_table_name, v_id, tg_op, auth.uid(),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['equipes','colaboradores','presencas','treinamentos','treinamento_participantes',
                           'clientes','atividades_diarias','reunioes','metas','registros_lider','registros_lider_historico']
  loop
    execute format('create trigger %I_auditoria after insert or update or delete on public.%I for each row execute function public.tg_auditoria()', t, t);
  end loop;
end $$;

-- Cadastro por convite: liga o login ao colaborador pelo e-mail.
-- O primeiro usuário de um banco sem gestor vira gestor.
create or replace function public.tg_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_colab uuid;
begin
  select id into v_colab from public.colaboradores
   where lower(email) = lower(new.email) and user_id is null and ativo
   limit 1;
  if v_colab is not null then
    update public.colaboradores set user_id = new.id where id = v_colab;
    return new;
  end if;
  if not exists (select 1 from public.colaboradores where nivel_acesso = 'gestor' and ativo) then
    insert into public.colaboradores (user_id, nome_completo, email, funcao, nivel_acesso, cargo, data_admissao)
    values (new.id,
            coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome_completo'), ''), split_part(new.email, '@', 1)),
            new.email, 'gestor', 'gestor', 'Gestor comercial', current_date);
    return new;
  end if;
  raise exception 'CADASTRO_NAO_AUTORIZADO: este e-mail não foi cadastrado pelo gestor.';
end $$;

create trigger auth_novo_usuario after insert on auth.users
  for each row execute function public.tg_novo_usuario();

-- Nunca deixar o sistema sem gestor ativo
create or replace function public.tg_protege_ultimo_gestor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.nivel_acesso = 'gestor' and old.ativo
     and (tg_op = 'DELETE' or new.nivel_acesso <> 'gestor' or not new.ativo)
     and not exists (select 1 from public.colaboradores
                      where nivel_acesso = 'gestor' and ativo and id <> old.id) then
    raise exception 'ULTIMO_GESTOR: o sistema precisa de pelo menos um gestor ativo.';
  end if;
  return coalesce(new, old);
end $$;

create trigger colaboradores_ultimo_gestor before update or delete on public.colaboradores
  for each row execute function public.tg_protege_ultimo_gestor();

-- Quem não é gestor não muda o próprio vínculo de login, nível ou e-mail (defesa extra além do RLS)
create or replace function public.tg_campos_protegidos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_gestor() and auth.uid() is not null and (
       new.user_id is distinct from old.user_id or
       new.nivel_acesso is distinct from old.nivel_acesso or
       new.email is distinct from old.email) then
    raise exception 'SEM_PERMISSAO: só o gestor altera acesso, e-mail e login.';
  end if;
  return new;
end $$;

create trigger colaboradores_campos_protegidos before update on public.colaboradores
  for each row execute function public.tg_campos_protegidos();

-- Preenche quem registrou
create or replace function public.tg_registrado_por() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name in ('presencas','atividades_diarias') then
    new.registrado_por := coalesce(public.meu_colaborador_id(), new.registrado_por);
  else
    if tg_op = 'INSERT' then new.criado_por := coalesce(public.meu_colaborador_id(), new.criado_por); end if;
  end if;
  return new;
end $$;

create trigger presencas_registrado before insert or update on public.presencas for each row execute function public.tg_registrado_por();
create trigger atividades_registrado before insert or update on public.atividades_diarias for each row execute function public.tg_registrado_por();
create trigger reunioes_criado before insert on public.reunioes for each row execute function public.tg_registrado_por();
create trigger treinamentos_criado before insert on public.treinamentos for each row execute function public.tg_registrado_por();
create trigger metas_criado before insert on public.metas for each row execute function public.tg_registrado_por();
create trigger registros_criado before insert on public.registros_lider for each row execute function public.tg_registrado_por();
create trigger registros_hist_criado before insert on public.registros_lider_historico for each row execute function public.tg_registrado_por();

-- Marca a data de conclusão do registro do líder
create or replace function public.tg_registro_concluido() returns trigger
language plpgsql as $$
begin
  if new.status <> 'concluido' then
    new.concluido_em := null;
  elsif tg_op = 'INSERT' then
    new.concluido_em := now();
  elsif old.status <> 'concluido' then
    new.concluido_em := now();
  end if;
  return new;
end $$;
create trigger registros_concluido before insert or update on public.registros_lider
  for each row execute function public.tg_registro_concluido();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.equipes enable row level security;
alter table public.colaboradores enable row level security;
alter table public.presencas enable row level security;
alter table public.treinamentos enable row level security;
alter table public.treinamento_participantes enable row level security;
alter table public.clientes enable row level security;
alter table public.atividades_diarias enable row level security;
alter table public.motivos_perda enable row level security;
alter table public.reunioes enable row level security;
alter table public.metas enable row level security;
alter table public.registros_lider enable row level security;
alter table public.registros_lider_historico enable row level security;
alter table public.integracoes enable row level security;
alter table public.auditoria enable row level security;

-- Tabelas de apoio: todo usuário ativo lê; só o gestor altera
create policy equipes_ler on public.equipes for select to authenticated using (public.meu_nivel() is not null);
create policy equipes_gestor on public.equipes for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
create policy clientes_ler on public.clientes for select to authenticated using (public.meu_nivel() is not null);
create policy clientes_gestor on public.clientes for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
create policy motivos_ler on public.motivos_perda for select to authenticated using (public.meu_nivel() is not null);
create policy motivos_gestor on public.motivos_perda for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
create policy integracoes_gestor on public.integracoes for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
create policy auditoria_gestor on public.auditoria for select to authenticated using (public.eh_gestor());

-- Colaboradores: vê quem pode ver; só o gestor cadastra, edita e exclui
create policy colab_ler on public.colaboradores for select to authenticated using (public.pode_ver(id));
create policy colab_inserir on public.colaboradores for insert to authenticated with check (public.eh_gestor());
create policy colab_editar on public.colaboradores for update to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
create policy colab_excluir on public.colaboradores for delete to authenticated using (public.eh_gestor());

-- Presença: vê quem pode ver; gestor e supervisor lançam para a equipe
create policy presenca_ler on public.presencas for select to authenticated using (public.pode_ver(colaborador_id));
create policy presenca_inserir on public.presencas for insert to authenticated with check (public.pode_gerir(colaborador_id));
create policy presenca_editar on public.presencas for update to authenticated using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));
create policy presenca_excluir on public.presencas for delete to authenticated using (public.pode_gerir(colaborador_id));

-- Treinamentos: todos veem o calendário; líderes criam e editam; só o gestor exclui
create policy trein_ler on public.treinamentos for select to authenticated using (public.meu_nivel() is not null);
create policy trein_inserir on public.treinamentos for insert to authenticated with check (public.eh_lider());
create policy trein_editar on public.treinamentos for update to authenticated using (public.eh_lider()) with check (public.eh_lider());
create policy trein_excluir on public.treinamentos for delete to authenticated using (public.eh_gestor());

create policy tp_ler on public.treinamento_participantes for select to authenticated using (public.pode_ver(colaborador_id));
create policy tp_inserir on public.treinamento_participantes for insert to authenticated with check (public.pode_gerir(colaborador_id));
create policy tp_editar on public.treinamento_participantes for update to authenticated using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));
create policy tp_excluir on public.treinamento_participantes for delete to authenticated using (public.pode_gerir(colaborador_id));

-- Atividades: o próprio colaborador lança as suas; líder lança da equipe; só líder exclui
create policy ativ_ler on public.atividades_diarias for select to authenticated using (public.pode_ver(colaborador_id));
create policy ativ_inserir on public.atividades_diarias for insert to authenticated
  with check (colaborador_id = public.meu_colaborador_id() or public.pode_gerir(colaborador_id));
create policy ativ_editar on public.atividades_diarias for update to authenticated
  using (colaborador_id = public.meu_colaborador_id() or public.pode_gerir(colaborador_id))
  with check (colaborador_id = public.meu_colaborador_id() or public.pode_gerir(colaborador_id));
create policy ativ_excluir on public.atividades_diarias for delete to authenticated using (public.pode_gerir(colaborador_id));

-- Reuniões: vê quem enxerga o SDR ou o vendedor; participantes e líderes editam; só líder exclui
create policy reun_ler on public.reunioes for select to authenticated using (public.pode_ver(sdr_id) or public.pode_ver(closer_id));
create policy reun_inserir on public.reunioes for insert to authenticated with check (
  public.eh_gestor()
  or (public.meu_nivel() = 'supervisor' and (public.pode_ver(sdr_id) or public.pode_ver(closer_id)))
  or sdr_id = public.meu_colaborador_id() or closer_id = public.meu_colaborador_id());
create policy reun_editar on public.reunioes for update to authenticated
  using (public.eh_gestor()
         or (public.meu_nivel() = 'supervisor' and (public.pode_ver(sdr_id) or public.pode_ver(closer_id)))
         or sdr_id = public.meu_colaborador_id() or closer_id = public.meu_colaborador_id())
  with check (public.eh_gestor()
         or (public.meu_nivel() = 'supervisor' and (public.pode_ver(sdr_id) or public.pode_ver(closer_id)))
         or sdr_id = public.meu_colaborador_id() or closer_id = public.meu_colaborador_id());
create policy reun_excluir on public.reunioes for delete to authenticated using (
  public.eh_gestor() or (public.meu_nivel() = 'supervisor' and (public.pode_ver(sdr_id) or public.pode_ver(closer_id))));

-- Metas: todos leem (para ver a própria meta e a da função/equipe); só o gestor define
create policy metas_ler on public.metas for select to authenticated using (
  public.meu_nivel() is not null and (escopo <> 'individual' or public.pode_ver(colaborador_id)));
create policy metas_gestor on public.metas for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());

-- Registros do líder: líder vê e gere os da equipe; colaborador só lê os próprios marcados como visíveis
create policy rl_ler on public.registros_lider for select to authenticated using (
  public.pode_gerir(colaborador_id)
  or (colaborador_id = public.meu_colaborador_id() and visivel_colaborador));
create policy rl_inserir on public.registros_lider for insert to authenticated with check (public.pode_gerir(colaborador_id));
create policy rl_editar on public.registros_lider for update to authenticated using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));
create policy rl_excluir on public.registros_lider for delete to authenticated using (public.eh_gestor());

create policy rlh_ler on public.registros_lider_historico for select to authenticated using (
  exists (select 1 from public.registros_lider r where r.id = registro_id
          and (public.pode_gerir(r.colaborador_id) or (r.colaborador_id = public.meu_colaborador_id() and r.visivel_colaborador))));
create policy rlh_inserir on public.registros_lider_historico for insert to authenticated with check (
  exists (select 1 from public.registros_lider r where r.id = registro_id and public.pode_gerir(r.colaborador_id)));

-- ---------------------------------------------------------------------
-- Funções de indicadores (rodam com as permissões de quem chama: cada um só soma o que pode ver)
-- ---------------------------------------------------------------------
create or replace function public.dias_uteis(p_inicio date, p_fim date) returns int
language sql immutable as $$
  select count(*)::int from generate_series(p_inicio, p_fim, interval '1 day') d
  where extract(isodow from d) < 6
$$;

-- Valor realizado de uma métrica para um colaborador num período
create or replace function public.metrica_realizada(p_colaborador uuid, p_metrica text, p_inicio date, p_fim date)
returns numeric language sql stable as $$
  select case
    when p_metrica in ('prospeccoes','ligacoes','ligacoes_atendidas','mensagens','contatos_efetivos','leads_trabalhados','leads_qualificados') then
      (select coalesce(sum(case p_metrica
          when 'prospeccoes' then a.prospeccoes when 'ligacoes' then a.ligacoes
          when 'ligacoes_atendidas' then a.ligacoes_atendidas when 'mensagens' then a.mensagens
          when 'contatos_efetivos' then a.contatos_efetivos when 'leads_trabalhados' then a.leads_trabalhados
          when 'leads_qualificados' then a.leads_qualificados end), 0)
       from public.atividades_diarias a
       where a.colaborador_id = p_colaborador and a.data between p_inicio and p_fim)
    when p_metrica = 'reunioes_agendadas' then
      (select count(*) from public.reunioes r where r.sdr_id = p_colaborador and r.agendada_em between p_inicio and p_fim)
    when p_metrica = 'reunioes_confirmadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status in ('confirmada','realizada') and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'reunioes_realizadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status = 'realizada' and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'propostas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.proposta_enviada
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'vendas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'faturamento' then
      (select coalesce(sum(r.valor), 0) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
  end
$$;

-- Meta de um colaborador para uma métrica, proporcional ao período (a mais específica vence)
create or replace function public.meta_para(p_colaborador uuid, p_metrica text, p_inicio date, p_fim date)
returns numeric language plpgsql stable as $$
declare
  c record; m record;
  v_dias int := public.dias_uteis(p_inicio, p_fim);
  v_tam int := p_fim - p_inicio + 1;
  v_dias_mes int;
begin
  select id, funcao, equipe_id into c from public.colaboradores where id = p_colaborador;
  if not found then return null; end if;

  select mt.* into m from public.metas mt
   where mt.metrica = p_metrica
     and mt.vigencia_inicio <= p_fim and (mt.vigencia_fim is null or mt.vigencia_fim >= p_inicio)
     and ((mt.escopo = 'individual' and mt.colaborador_id = c.id)
       or (mt.escopo = 'equipe' and mt.equipe_id = c.equipe_id and (mt.funcao is null or mt.funcao = c.funcao))
       or (mt.escopo = 'funcao' and mt.funcao = c.funcao)
       or (mt.escopo = 'geral'))
   order by case mt.escopo when 'individual' then 1 when 'equipe' then 2 when 'funcao' then 3 else 4 end,
            case when v_tam >= 28 and mt.periodo = 'mensal' then 0
                 when v_tam between 5 and 27 and mt.periodo = 'semanal' then 0
                 when v_tam < 5 and mt.periodo = 'diaria' then 0 else 1 end,
            mt.vigencia_inicio desc
   limit 1;
  if not found then return null; end if;

  if m.periodo = 'diaria' then
    return m.valor * v_dias;
  elsif m.periodo = 'semanal' then
    return round(m.valor * v_dias / 5.0, 2);
  else
    v_dias_mes := public.dias_uteis(date_trunc('month', p_inicio)::date,
                                    (date_trunc('month', p_inicio) + interval '1 month - 1 day')::date);
    return round(m.valor * v_dias / greatest(v_dias_mes, 1), 2);
  end if;
end $$;

-- Métrica principal de cada função (usada no semáforo e no ranking)
create or replace function public.metrica_principal(p_funcao public.funcao) returns text
language sql immutable as $$
  select case p_funcao when 'sdr' then 'reunioes_agendadas' when 'closer' then 'faturamento'
                       when 'vendedor' then 'faturamento' else null end
$$;

-- Desempenho por colaborador no período
create or replace function public.desempenho_colaboradores(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  dias_presente int, dias_ausente int, dias_atrasado int, dias_justificada int, dias_folga int,
  prospeccoes numeric, ligacoes numeric, contatos_efetivos numeric, mensagens numeric,
  leads_qualificados numeric, reunioes_agendadas numeric, reunioes_realizadas numeric,
  propostas numeric, vendas numeric, faturamento numeric,
  metrica_principal text, realizado_principal numeric, meta_principal numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with base as (
    select c.* from public.colaboradores c
    where c.ativo and c.funcao in ('sdr','closer','vendedor')
      and (p_equipe is null or c.equipe_id = p_equipe)
      and (p_colaborador is null or c.id = p_colaborador)
  ), calc as (
    select b.id, b.nome_completo, b.funcao, b.equipe_id,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'presente')::int as pres,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'ausente')::int as aus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'atrasado')::int as atr,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'justificada')::int as jus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'folga')::int as fol,
      public.metrica_realizada(b.id, 'prospeccoes', p_inicio, p_fim) as prosp,
      public.metrica_realizada(b.id, 'ligacoes', p_inicio, p_fim) as lig,
      public.metrica_realizada(b.id, 'contatos_efetivos', p_inicio, p_fim) as cont,
      public.metrica_realizada(b.id, 'mensagens', p_inicio, p_fim) as msg,
      public.metrica_realizada(b.id, 'leads_qualificados', p_inicio, p_fim) as lq,
      public.metrica_realizada(b.id, 'reunioes_agendadas', p_inicio, p_fim) as rag,
      public.metrica_realizada(b.id, 'reunioes_realizadas', p_inicio, p_fim) as rre,
      public.metrica_realizada(b.id, 'propostas', p_inicio, p_fim) as prop,
      public.metrica_realizada(b.id, 'vendas', p_inicio, p_fim) as ven,
      public.metrica_realizada(b.id, 'faturamento', p_inicio, p_fim) as fat,
      public.metrica_principal(b.funcao) as mp
    from base b
  ), comp as (
    select calc.*,
      public.metrica_realizada(id, mp, p_inicio, p_fim) as rp,
      public.meta_para(id, mp, p_inicio, p_fim) as mt
    from calc
  )
  select id, nome_completo, funcao, equipe_id, pres, aus, atr, jus, fol,
         prosp, lig, cont, msg, lq, rag, rre, prop, ven, fat,
         mp, rp, mt,
         case when mt > 0 then round(rp / mt * 100, 1) end,
         case when mt is null or mt = 0 then 'sem_meta'
              when rp / mt >= 1 then 'verde' when rp / mt >= 0.7 then 'amarelo' else 'vermelho' end
  from comp
$$;

-- Resumo geral da operação (dashboard e relatórios)
create or replace function public.resumo_operacao(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns jsonb language sql stable as $$
  with col as (
    select c.id from public.colaboradores c
    where c.ativo and (p_equipe is null or c.equipe_id = p_equipe) and (p_colaborador is null or c.id = p_colaborador)
  ), pres as (
    select p.status, count(*) n from public.presencas p
    where p.data between p_inicio and p_fim and p.colaborador_id in (select id from col)
    group by p.status
  ), sem_registro as (
    select count(*) n from col
    cross join generate_series(p_inicio, least(p_fim, current_date), interval '1 day') d
    where extract(isodow from d) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = col.id and p.data = d::date)
  ), ativ as (
    select coalesce(sum(prospeccoes),0) prosp, coalesce(sum(ligacoes),0) lig, coalesce(sum(ligacoes_atendidas),0) lat,
           coalesce(sum(mensagens),0) msg, coalesce(sum(contatos_efetivos),0) cont,
           coalesce(sum(leads_trabalhados),0) lt, coalesce(sum(leads_qualificados),0) lq
    from public.atividades_diarias a
    where a.data between p_inicio and p_fim and a.colaborador_id in (select id from col)
  ), reun as (
    select * from public.reunioes r
    where r.sdr_id in (select id from col) or r.closer_id in (select id from col)
  ), reun_periodo as (
    select * from reun where data_hora::date between p_inicio and p_fim
  ), trein as (
    select t.id from public.treinamentos t
    where t.status = 'realizado' and t.inicio::date between p_inicio and p_fim
  ), part as (
    select tp.presenca from public.treinamento_participantes tp
    where tp.treinamento_id in (select id from trein) and tp.colaborador_id in (select id from col)
  ), desemp as (
    select * from public.desempenho_colaboradores(p_inicio, p_fim, p_equipe, p_colaborador)
  )
  select jsonb_build_object(
    'colaboradores', (select count(*) from col),
    'presentes', coalesce((select n from pres where status = 'presente'), 0),
    'atrasados', coalesce((select n from pres where status = 'atrasado'), 0),
    'ausentes', coalesce((select n from pres where status = 'ausente'), 0),
    'justificadas', coalesce((select n from pres where status = 'justificada'), 0),
    'folgas', coalesce((select n from pres where status = 'folga'), 0),
    'sem_registro', (select n from sem_registro),
    'treinamentos_realizados', (select count(*) from trein),
    'participacao_treinamentos', (select case when count(*) filter (where presenca <> 'pendente') > 0
        then round(100.0 * count(*) filter (where presenca = 'presente') / count(*) filter (where presenca <> 'pendente'), 1) end from part),
    'prospeccoes', (select prosp from ativ), 'ligacoes', (select lig from ativ), 'ligacoes_atendidas', (select lat from ativ),
    'mensagens', (select msg from ativ), 'contatos_efetivos', (select cont from ativ),
    'leads_trabalhados', (select lt from ativ), 'leads_qualificados', (select lq from ativ),
    'reunioes_agendadas', (select count(*) from reun where agendada_em between p_inicio and p_fim),
    'reunioes_confirmadas', (select count(*) from reun_periodo where status = 'confirmada'),
    'reunioes_realizadas', (select count(*) from reun_periodo where status = 'realizada'),
    'reunioes_canceladas', (select count(*) from reun_periodo where status = 'cancelada'),
    'reunioes_remarcadas', (select count(*) from reun_periodo where status = 'remarcada'),
    'no_show', (select count(*) from reun_periodo where status = 'no_show'),
    'taxa_comparecimento', (select case when count(*) filter (where status in ('realizada','no_show')) > 0
        then round(100.0 * count(*) filter (where status = 'realizada') / count(*) filter (where status in ('realizada','no_show')), 1) end from reun_periodo),
    'propostas', (select count(*) from reun_periodo where proposta_enviada),
    'negociacoes_abertas', (select count(*) from reun where resultado in ('em_negociacao','proposta_enviada')),
    'vendas', (select count(*) from reun_periodo where resultado = 'venda'),
    'vendas_perdidas', (select count(*) from reun_periodo where resultado = 'perdida'),
    'faturamento', (select coalesce(sum(valor),0) from reun_periodo where resultado = 'venda'),
    'ticket_medio', (select case when count(*) > 0 then round(sum(valor) / count(*), 2) end from reun_periodo where resultado = 'venda'),
    'taxa_conversao', (select case when count(*) filter (where status = 'realizada') > 0
        then round(100.0 * count(*) filter (where resultado = 'venda') / count(*) filter (where status = 'realizada'), 1) end from reun_periodo),
    'atingimento_metas', (select round(avg(least(atingimento, 200)), 1) from desemp where atingimento is not null),
    'semaforo', (select jsonb_build_object(
        'verde', count(*) filter (where semaforo = 'verde'),
        'amarelo', count(*) filter (where semaforo = 'amarelo'),
        'vermelho', count(*) filter (where semaforo = 'vermelho'),
        'sem_meta', count(*) filter (where semaforo = 'sem_meta')) from desemp)
  )
$$;

-- Alertas automáticos do dia
create or replace function public.alertas(p_data date default current_date)
returns table (severidade text, tipo text, colaborador_id uuid, referencia_id uuid, mensagem text)
language sql stable as $$
  with col as (select * from public.colaboradores where ativo and funcao <> 'gestor'),
  semana as (select greatest(date_trunc('week', p_data)::date, p_data - 6) ini, p_data fim),
  -- presença do dia
  a1 as (
    select 'atencao', 'sem_presenca', c.id, null::uuid, c.nome_completo || ' está sem presença registrada hoje'
    from col c where extract(isodow from p_data) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = p_data)
  ), a2 as (
    select case when p.status = 'ausente' then 'critico' else 'atencao' end,
           case when p.status = 'ausente' then 'ausente' else 'atraso' end, c.id, p.id,
           c.nome_completo || case when p.status = 'ausente' then ' faltou hoje sem justificativa' else ' chegou atrasado hoje' || coalesce(' (' || to_char(p.hora_entrada, 'HH24:MI') || ')', '') end
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data = p_data and p.status in ('ausente','atrasado')
  ), a3 as (
    select 'critico', 'atrasos_recorrentes', c.id, null::uuid,
           c.nome_completo || ' tem ' || count(*) || ' atrasos nos últimos 30 dias'
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data between p_data - 29 and p_data and p.status = 'atrasado'
    group by c.id, c.nome_completo having count(*) >= 3
  ), a4 as (
    select 'atencao', 'treinamento_nao_realizado', null::uuid, t.id,
           'O treinamento "' || t.nome || '" de ' || to_char(t.inicio, 'DD/MM') || ' não foi marcado como realizado'
    from public.treinamentos t where t.status = 'planejado' and t.inicio::date < p_data and t.inicio::date >= p_data - 30
  ), a5 as (
    select 'atencao', 'ausencia_treinamento', tp.colaborador_id, t.id,
           c.nome_completo || ' faltou ao treinamento "' || t.nome || '" (' || to_char(t.inicio, 'DD/MM') || ')'
    from public.treinamento_participantes tp join public.treinamentos t on t.id = tp.treinamento_id
    join col c on c.id = tp.colaborador_id
    where tp.presenca = 'ausente' and tp.obrigatorio and t.inicio::date between p_data - 14 and p_data
  ), d as (
    select x.* from semana s, public.desempenho_colaboradores(s.ini, s.fim) x
  ), a6 as (
    select 'critico', 'sdr_prospeccao_baixa', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || round(d.prospeccoes / m.meta * 100) || '% da meta de prospecção da semana'
    from d cross join lateral (select public.meta_para(d.colaborador_id, 'prospeccoes', s.ini, s.fim) meta from semana s) m
    where d.funcao = 'sdr' and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao = 'sdr' and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao in ('closer','vendedor') and d.semaforo = 'vermelho'
  ), a9 as (
    select 'atencao', 'comparecimento_baixo', c.id, null::uuid,
           c.nome_completo || ' tem ' || round(100.0 * count(*) filter (where r.status = 'realizada') / count(*)) || '% de comparecimento nas reuniões dos últimos 30 dias'
    from public.reunioes r join col c on c.id in (r.sdr_id, r.closer_id)
    where r.data_hora::date between p_data - 29 and p_data and r.status in ('realizada','no_show')
    group by c.id, c.nome_completo
    having count(*) >= 5 and count(*) filter (where r.status = 'realizada')::numeric / count(*) < 0.7
  ), a10 as (
    select 'atencao', 'queda_produtividade', c.id, null::uuid,
           c.nome_completo || ' caiu de ' || ant.v || ' para ' || atual.v || ' prospecções (últimos 7 dias contra os 7 anteriores)'
    from col c
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 6, p_data) v) atual
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 13, p_data - 7) v) ant
    where c.funcao = 'sdr' and ant.v >= 50 and atual.v < ant.v * 0.7
  ), a11 as (
    select 'critico', 'plano_vencido', r.colaborador_id, r.id,
           'O ' || case r.tipo when 'pdi' then 'PDI' else 'plano de ação' end || ' "' || r.titulo || '" de ' || c.nome_completo || ' venceu em ' || to_char(r.prazo, 'DD/MM')
    from public.registros_lider r join public.colaboradores c on c.id = r.colaborador_id
    where r.tipo in ('plano_acao','pdi') and r.status in ('aberto','em_andamento') and r.prazo < p_data
  )
  select * from a1 union all select * from a2 union all select * from a3 union all select * from a4
  union all select * from a5 union all select * from a6 union all select * from a7 union all select * from a8
  union all select * from a9 union all select * from a10 union all select * from a11
$$;

grant execute on function public.resumo_operacao(date, date, uuid, uuid) to authenticated;
grant execute on function public.desempenho_colaboradores(date, date, uuid, uuid) to authenticated;
grant execute on function public.alertas(date) to authenticated;
grant execute on function public.meta_para(uuid, text, date, date) to authenticated;
grant execute on function public.metrica_realizada(uuid, text, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- Dados iniciais
-- ---------------------------------------------------------------------
insert into public.motivos_perda (nome) values
  ('Preço'), ('Sem orçamento no momento'), ('Fechou com concorrente'), ('Sem decisor na reunião'),
  ('Timing / não é prioridade'), ('Produto não atende'), ('Parou de responder');


-- ===== 0002_permissoes.sql =====
-- =====================================================================
-- Acesso às tabelas para usuários logados.
-- Projetos novos do Supabase não liberam tabelas automaticamente.
-- Isto só abre a porta para quem está logado; quem vê o quê continua
-- decidido pelas regras de Row Level Security da migração 0001.
-- Visitantes sem login (papel anon) não recebem nenhum acesso.
-- =====================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Tabelas e funções criadas nas próximas etapas recebem o mesmo acesso
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

-- Garantia: visitante sem login não lê nada
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;


-- ===== 0003_presenca_treinamentos.sql =====
-- =====================================================================
-- Etapa 2 — presença e treinamentos
-- Pode ser rodado mais de uma vez sem erro: só cria o que ainda não existe.
-- =====================================================================

-- Fuso do Brasil: datas de reuniões e treinamentos à noite não "pulam" para o dia seguinte
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/Sao_Paulo');
exception when others then
  raise notice 'Fuso não alterado: %', sqlerrm;
end $$;

-- Configurações gerais (uma linha só)
create table if not exists public.configuracoes (
  id int primary key default 1 check (id = 1),
  hora_entrada time not null default '08:00',
  tolerancia_minutos int not null default 10 check (tolerancia_minutos between 0 and 120),
  atualizado_em timestamptz not null default now()
);
insert into public.configuracoes (id) values (1) on conflict (id) do nothing;

alter table public.configuracoes enable row level security;
drop policy if exists config_ler on public.configuracoes;
drop policy if exists config_gestor on public.configuracoes;
create policy config_ler on public.configuracoes for select to authenticated using (public.meu_nivel() is not null);
create policy config_gestor on public.configuracoes for update to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
grant select, update on public.configuracoes to authenticated;

drop trigger if exists configuracoes_atualizado on public.configuracoes;
create trigger configuracoes_atualizado before update on public.configuracoes
  for each row execute function public.tg_atualizado_em();
drop trigger if exists configuracoes_auditoria on public.configuracoes;
create trigger configuracoes_auditoria after insert or update or delete on public.configuracoes
  for each row execute function public.tg_auditoria();

-- Atraso automático: "presente" com entrada depois do horário + tolerância vira "atrasado"
create or replace function public.tg_atraso_automatico() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limite time;
begin
  if new.status = 'presente' and new.hora_entrada is not null then
    select (hora_entrada + make_interval(mins => tolerancia_minutos))::time into v_limite
      from public.configuracoes where id = 1;
    if v_limite is not null and new.hora_entrada > v_limite then
      new.status := 'atrasado';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists presencas_atraso on public.presencas;
create trigger presencas_atraso before insert or update on public.presencas
  for each row execute function public.tg_atraso_automatico();

-- Treinamento: nota e aproveitamento só para quem participou
alter table public.treinamento_participantes drop constraint if exists tp_avaliacao_so_presente;
alter table public.treinamento_participantes
  add constraint tp_avaliacao_so_presente
  check (presenca = 'presente' or (nota is null and aproveitamento is null));


-- ===== 0004_rotina_do_time.sql =====
-- =====================================================================
-- Rotina do time: encontros fixos da semana (daily, treinamento…) e a chamada de cada encontro
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.rituais (
  id uuid primary key default gen_random_uuid(),
  dia_semana smallint not null check (dia_semana between 1 and 7),   -- 1 = segunda … 7 = domingo
  hora time not null,
  titulo text not null check (length(trim(titulo)) between 2 and 40), -- ex.: Daily, Treinamento, Sala Dubai
  local text check (local is null or length(local) <= 60),            -- ex.: Sala New York
  local_detalhe text check (local_detalhe is null or length(local_detalhe) <= 60), -- ex.: Sala do café
  destaque boolean not null default false,                             -- card em verde-limão
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists rituais_dia_idx on public.rituais (dia_semana, hora);

create table if not exists public.ritual_presencas (
  ritual_id uuid not null references public.rituais(id) on delete cascade,
  data date not null,
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  status text not null check (status in ('presente','atrasado','ausente','justificado')),
  observacao text check (observacao is null or length(observacao) <= 300),
  registrado_por uuid references public.colaboradores(id) on delete set null,
  registrado_em timestamptz not null default now(),
  primary key (ritual_id, data, colaborador_id)
);
create index if not exists ritual_presencas_data_idx on public.ritual_presencas (data);
create index if not exists ritual_presencas_colab_idx on public.ritual_presencas (colaborador_id);

-- A data da chamada precisa cair no dia da semana do encontro
create or replace function public.tg_ritual_dia_certo() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dia smallint;
begin
  select dia_semana into v_dia from public.rituais where id = new.ritual_id;
  if v_dia is not null and extract(isodow from new.data)::smallint <> v_dia then
    raise exception 'DIA_ERRADO: esta data não é o dia da semana deste encontro.';
  end if;
  new.registrado_por := coalesce(public.meu_colaborador_id(), new.registrado_por);
  new.registrado_em := now();
  return new;
end $$;

drop trigger if exists ritual_presencas_valida on public.ritual_presencas;
create trigger ritual_presencas_valida before insert or update on public.ritual_presencas
  for each row execute function public.tg_ritual_dia_certo();

drop trigger if exists rituais_atualizado on public.rituais;
create trigger rituais_atualizado before update on public.rituais
  for each row execute function public.tg_atualizado_em();
drop trigger if exists rituais_auditoria on public.rituais;
create trigger rituais_auditoria after insert or update or delete on public.rituais
  for each row execute function public.tg_auditoria();
drop trigger if exists ritual_presencas_auditoria on public.ritual_presencas;
create trigger ritual_presencas_auditoria after insert or update or delete on public.ritual_presencas
  for each row execute function public.tg_auditoria();

-- Permissões: todos veem a rotina; só o gestor muda; chamada segue as regras da presença
alter table public.rituais enable row level security;
alter table public.ritual_presencas enable row level security;

drop policy if exists rituais_ler on public.rituais;
drop policy if exists rituais_gestor on public.rituais;
create policy rituais_ler on public.rituais for select to authenticated using (public.meu_nivel() is not null);
create policy rituais_gestor on public.rituais for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());

drop policy if exists rp_ler on public.ritual_presencas;
drop policy if exists rp_inserir on public.ritual_presencas;
drop policy if exists rp_editar on public.ritual_presencas;
drop policy if exists rp_excluir on public.ritual_presencas;
create policy rp_ler on public.ritual_presencas for select to authenticated using (public.pode_ver(colaborador_id));
create policy rp_inserir on public.ritual_presencas for insert to authenticated with check (public.pode_gerir(colaborador_id));
create policy rp_editar on public.ritual_presencas for update to authenticated using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));
create policy rp_excluir on public.ritual_presencas for delete to authenticated using (public.pode_gerir(colaborador_id));

grant select, insert, update, delete on public.rituais, public.ritual_presencas to authenticated;

-- Rotina inicial do Grupo Silva (só se ainda não houver nenhuma)
insert into public.rituais (dia_semana, hora, titulo, local, local_detalhe, destaque)
select * from (values
  (1::smallint, '09:30'::time, 'Daily', null::text, null::text, false),
  (2::smallint, '09:00'::time, 'Treinamento', 'Sala New York', 'Sala do café', true),
  (3::smallint, '09:30'::time, 'Daily', null, null, false),
  (4::smallint, '10:00'::time, 'Sala Dubai', 'Sala de treinamento', null, true),
  (5::smallint, '09:30'::time, 'Daily', null, null, false)
) as v(dia_semana, hora, titulo, local, local_detalhe, destaque)
where not exists (select 1 from public.rituais);


-- ===== 0005_prospeccao_reunioes_vendas.sql =====
-- =====================================================================
-- Etapa 3 — prospecção (SDR), reuniões e vendas
-- Só funções (create or replace): pode ser rodado mais de uma vez sem erro.
-- Todas rodam com as permissões de quem chama: cada um só soma o que pode ver.
-- =====================================================================

-- Reunião remarcada não conta como novo agendamento do SDR (a original já contou)
create or replace function public.metrica_realizada(p_colaborador uuid, p_metrica text, p_inicio date, p_fim date)
returns numeric language sql stable as $$
  select case
    when p_metrica in ('prospeccoes','ligacoes','ligacoes_atendidas','mensagens','contatos_efetivos','leads_trabalhados','leads_qualificados') then
      (select coalesce(sum(case p_metrica
          when 'prospeccoes' then a.prospeccoes when 'ligacoes' then a.ligacoes
          when 'ligacoes_atendidas' then a.ligacoes_atendidas when 'mensagens' then a.mensagens
          when 'contatos_efetivos' then a.contatos_efetivos when 'leads_trabalhados' then a.leads_trabalhados
          when 'leads_qualificados' then a.leads_qualificados end), 0)
       from public.atividades_diarias a
       where a.colaborador_id = p_colaborador and a.data between p_inicio and p_fim)
    when p_metrica = 'reunioes_agendadas' then
      (select count(*) from public.reunioes r where r.sdr_id = p_colaborador and r.reuniao_origem_id is null
         and r.agendada_em between p_inicio and p_fim)
    when p_metrica = 'reunioes_confirmadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status in ('confirmada','realizada') and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'reunioes_realizadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status = 'realizada' and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'propostas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.proposta_enviada
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'vendas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'faturamento' then
      (select coalesce(sum(r.valor), 0) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
  end
$$;

-- Painel dos SDRs
create or replace function public.desempenho_sdr(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, equipe_id uuid,
  prospeccoes numeric, ligacoes numeric, ligacoes_atendidas numeric, mensagens numeric, contatos_efetivos numeric,
  leads_trabalhados numeric, leads_qualificados numeric,
  reunioes_agendadas bigint, reunioes_confirmadas bigint, reunioes_realizadas bigint, no_show bigint, reunioes_perdidas bigint,
  taxa_conexao numeric, taxa_conversao numeric, taxa_comparecimento numeric,
  meta_prospeccoes numeric, meta_agendadas numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with sdr as (
    select c.id, c.nome_completo, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao = 'sdr' and (p_equipe is null or c.equipe_id = p_equipe)
  ), ativ as (
    select a.colaborador_id,
      sum(a.prospeccoes) prosp, sum(a.ligacoes) lig, sum(a.ligacoes_atendidas) lat, sum(a.mensagens) msg,
      sum(a.contatos_efetivos) cont, sum(a.leads_trabalhados) lt, sum(a.leads_qualificados) lq
    from public.atividades_diarias a where a.data between p_inicio and p_fim group by a.colaborador_id
  ), ag as (
    select r.sdr_id, count(*) n from public.reunioes r
    where r.agendada_em between p_inicio and p_fim and r.reuniao_origem_id is null group by r.sdr_id
  ), na_agenda as (
    select r.sdr_id,
      count(*) filter (where r.status in ('confirmada','realizada')) conf,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.status in ('no_show','cancelada')) perd
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.sdr_id
  ), base as (
    select s.id, s.nome_completo, s.equipe_id,
      coalesce(a.prosp,0) prosp, coalesce(a.lig,0) lig, coalesce(a.lat,0) lat, coalesce(a.msg,0) msg,
      coalesce(a.cont,0) cont, coalesce(a.lt,0) lt, coalesce(a.lq,0) lq,
      coalesce(g.n,0) agend, coalesce(n.conf,0) conf, coalesce(n.real,0) real, coalesce(n.ns,0) ns, coalesce(n.perd,0) perd,
      public.meta_para(s.id, 'prospeccoes', p_inicio, p_fim) mprosp,
      public.meta_para(s.id, 'reunioes_agendadas', p_inicio, p_fim) mag
    from sdr s
    left join ativ a on a.colaborador_id = s.id
    left join ag g on g.sdr_id = s.id
    left join na_agenda n on n.sdr_id = s.id
  )
  select id, nome_completo, equipe_id, prosp, lig, lat, msg, cont, lt, lq, agend, conf, real, ns, perd,
    case when lig > 0 then round(100.0 * lat / lig, 1) end,
    case when cont > 0 then round(100.0 * agend / cont, 1) end,
    case when real + ns > 0 then round(100.0 * real / (real + ns), 1) end,
    mprosp, mag,
    case when mag > 0 then round(100.0 * agend / mag, 1) end,
    case when mag is null or mag = 0 then 'sem_meta' when agend / mag >= 1 then 'verde' when agend / mag >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- Painel de closers e vendedores
create or replace function public.desempenho_vendas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  reunioes_recebidas bigint, reunioes_realizadas bigint, no_show bigint, propostas bigint, negociacoes_abertas bigint,
  vendas bigint, vendas_perdidas bigint, faturamento numeric, ticket_medio numeric, taxa_conversao numeric,
  meta_faturamento numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with v as (
    select c.id, c.nome_completo, c.funcao, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao in ('closer','vendedor') and (p_equipe is null or c.equipe_id = p_equipe)
  ), r as (
    select r.closer_id,
      count(*) filter (where r.status not in ('cancelada','remarcada')) receb,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.proposta_enviada) prop,
      count(*) filter (where r.resultado = 'venda') ven,
      count(*) filter (where r.resultado = 'perdida') perd,
      coalesce(sum(r.valor) filter (where r.resultado = 'venda'), 0) fat
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.closer_id
  ), neg as (
    select r.closer_id, count(*) n from public.reunioes r
    where r.resultado in ('em_negociacao','proposta_enviada') and r.data_hora::date <= p_fim group by r.closer_id
  ), base as (
    select v.id, v.nome_completo, v.funcao, v.equipe_id,
      coalesce(r.receb,0) receb, coalesce(r.real,0) real, coalesce(r.ns,0) ns, coalesce(r.prop,0) prop,
      coalesce(n.n,0) neg, coalesce(r.ven,0) ven, coalesce(r.perd,0) perd, coalesce(r.fat,0) fat,
      public.meta_para(v.id, 'faturamento', p_inicio, p_fim) mfat
    from v left join r on r.closer_id = v.id left join neg n on n.closer_id = v.id
  )
  select id, nome_completo, funcao, equipe_id, receb, real, ns, prop, neg, ven, perd, fat,
    case when ven > 0 then round(fat / ven, 2) end,
    case when real > 0 then round(100.0 * ven / real, 1) end,
    mfat,
    case when mfat > 0 then round(100.0 * fat / mfat, 1) end,
    case when mfat is null or mfat = 0 then 'sem_meta' when fat / mfat >= 1 then 'verde' when fat / mfat >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- Motivos de perda no período
create or replace function public.motivos_perda_resumo(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (motivo text, quantidade bigint)
language sql stable as $$
  select coalesce(m.nome, 'Sem motivo'), count(*)
  from public.reunioes r
  left join public.motivos_perda m on m.id = r.motivo_perda_id
  left join public.colaboradores c on c.id = r.closer_id
  where r.resultado = 'perdida' and r.data_hora::date between p_inicio and p_fim
    and (p_equipe is null or c.equipe_id = p_equipe)
  group by 1 order by 2 desc
$$;

-- Resumo geral: mesma regra de agendamento (remarcação não conta de novo)
create or replace function public.resumo_operacao(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns jsonb language sql stable as $$
  with col as (
    select c.id from public.colaboradores c
    where c.ativo and (p_equipe is null or c.equipe_id = p_equipe) and (p_colaborador is null or c.id = p_colaborador)
  ), pres as (
    select p.status, count(*) n from public.presencas p
    where p.data between p_inicio and p_fim and p.colaborador_id in (select id from col)
    group by p.status
  ), sem_registro as (
    select count(*) n from col
    cross join generate_series(p_inicio, least(p_fim, current_date), interval '1 day') d
    where extract(isodow from d) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = col.id and p.data = d::date)
  ), ativ as (
    select coalesce(sum(prospeccoes),0) prosp, coalesce(sum(ligacoes),0) lig, coalesce(sum(ligacoes_atendidas),0) lat,
           coalesce(sum(mensagens),0) msg, coalesce(sum(contatos_efetivos),0) cont,
           coalesce(sum(leads_trabalhados),0) lt, coalesce(sum(leads_qualificados),0) lq
    from public.atividades_diarias a
    where a.data between p_inicio and p_fim and a.colaborador_id in (select id from col)
  ), reun as (
    select * from public.reunioes r
    where r.sdr_id in (select id from col) or r.closer_id in (select id from col)
  ), reun_periodo as (
    select * from reun where data_hora::date between p_inicio and p_fim
  ), trein as (
    select t.id from public.treinamentos t
    where t.status = 'realizado' and t.inicio::date between p_inicio and p_fim
  ), part as (
    select tp.presenca from public.treinamento_participantes tp
    where tp.treinamento_id in (select id from trein) and tp.colaborador_id in (select id from col)
  ), desemp as (
    select * from public.desempenho_colaboradores(p_inicio, p_fim, p_equipe, p_colaborador)
  )
  select jsonb_build_object(
    'colaboradores', (select count(*) from col),
    'presentes', coalesce((select n from pres where status = 'presente'), 0),
    'atrasados', coalesce((select n from pres where status = 'atrasado'), 0),
    'ausentes', coalesce((select n from pres where status = 'ausente'), 0),
    'justificadas', coalesce((select n from pres where status = 'justificada'), 0),
    'folgas', coalesce((select n from pres where status = 'folga'), 0),
    'sem_registro', (select n from sem_registro),
    'treinamentos_realizados', (select count(*) from trein),
    'participacao_treinamentos', (select case when count(*) filter (where presenca <> 'pendente') > 0
        then round(100.0 * count(*) filter (where presenca = 'presente') / count(*) filter (where presenca <> 'pendente'), 1) end from part),
    'prospeccoes', (select prosp from ativ), 'ligacoes', (select lig from ativ), 'ligacoes_atendidas', (select lat from ativ),
    'mensagens', (select msg from ativ), 'contatos_efetivos', (select cont from ativ),
    'leads_trabalhados', (select lt from ativ), 'leads_qualificados', (select lq from ativ),
    'reunioes_agendadas', (select count(*) from reun where agendada_em between p_inicio and p_fim and reuniao_origem_id is null),
    'reunioes_confirmadas', (select count(*) from reun_periodo where status = 'confirmada'),
    'reunioes_realizadas', (select count(*) from reun_periodo where status = 'realizada'),
    'reunioes_canceladas', (select count(*) from reun_periodo where status = 'cancelada'),
    'reunioes_remarcadas', (select count(*) from reun_periodo where status = 'remarcada'),
    'no_show', (select count(*) from reun_periodo where status = 'no_show'),
    'taxa_comparecimento', (select case when count(*) filter (where status in ('realizada','no_show')) > 0
        then round(100.0 * count(*) filter (where status = 'realizada') / count(*) filter (where status in ('realizada','no_show')), 1) end from reun_periodo),
    'propostas', (select count(*) from reun_periodo where proposta_enviada),
    'negociacoes_abertas', (select count(*) from reun where resultado in ('em_negociacao','proposta_enviada')),
    'vendas', (select count(*) from reun_periodo where resultado = 'venda'),
    'vendas_perdidas', (select count(*) from reun_periodo where resultado = 'perdida'),
    'faturamento', (select coalesce(sum(valor),0) from reun_periodo where resultado = 'venda'),
    'ticket_medio', (select case when count(*) > 0 then round(sum(valor) / count(*), 2) end from reun_periodo where resultado = 'venda'),
    'taxa_conversao', (select case when count(*) filter (where status = 'realizada') > 0
        then round(100.0 * count(*) filter (where resultado = 'venda') / count(*) filter (where status = 'realizada'), 1) end from reun_periodo),
    'atingimento_metas', (select round(avg(least(atingimento, 200)), 1) from desemp where atingimento is not null),
    'semaforo', (select jsonb_build_object(
        'verde', count(*) filter (where semaforo = 'verde'),
        'amarelo', count(*) filter (where semaforo = 'amarelo'),
        'vermelho', count(*) filter (where semaforo = 'vermelho'),
        'sem_meta', count(*) filter (where semaforo = 'sem_meta')) from desemp)
  )
$$;

-- Diretório do time: só nome e função de quem está ativo, para qualquer usuário logado.
-- Permite ao SDR escolher o vendedor da reunião e ver o nome dele na agenda,
-- sem liberar o resto do cadastro (e-mail, telefone, presença, indicadores).
create or replace function public.diretorio_time()
returns table (id uuid, nome text, funcao public.funcao)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome_completo, c.funcao from public.colaboradores c
  where c.ativo and public.meu_nivel() is not null
  order by c.nome_completo
$$;
grant execute on function public.diretorio_time() to authenticated;
revoke execute on function public.diretorio_time() from anon;

grant execute on function public.desempenho_sdr(date, date, uuid) to authenticated;
grant execute on function public.desempenho_vendas(date, date, uuid) to authenticated;
grant execute on function public.motivos_perda_resumo(date, date, uuid) to authenticated;


-- ===== 0006_metas_alertas.sql =====
-- =====================================================================
-- Etapa 4 — metas, performance e alertas
-- Só funções (create or replace): pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- Atingimento de cada meta de cada pessoa no período (só métricas que têm meta)
create or replace function public.atingimento_metas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  metrica text, realizado numeric, meta numeric, atingimento numeric, semaforo text)
language sql stable as $$
  select c.id, c.nome_completo, c.funcao, c.equipe_id, m.metrica, r.v, mt.v,
    round(100.0 * r.v / mt.v, 1),
    case when r.v / mt.v >= 1 then 'verde' when r.v / mt.v >= 0.7 then 'amarelo' else 'vermelho' end
  from public.colaboradores c
  cross join unnest(public.metricas_validas()) as m(metrica)
  cross join lateral (select public.meta_para(c.id, m.metrica, p_inicio, p_fim) as v) mt
  cross join lateral (select public.metrica_realizada(c.id, m.metrica, p_inicio, p_fim) as v) r
  where c.ativo and c.funcao in ('sdr','closer','vendedor')
    and (p_equipe is null or c.equipe_id = p_equipe)
    and mt.v > 0
$$;
grant execute on function public.atingimento_metas(date, date, uuid) to authenticated;

-- Alertas automáticos (versão ampliada)
create or replace function public.alertas(p_data date default current_date)
returns table (severidade text, tipo text, colaborador_id uuid, referencia_id uuid, mensagem text)
language sql stable as $$
  with col as (select * from public.colaboradores where ativo and funcao <> 'gestor'),
  semana as (select greatest(date_trunc('week', p_data)::date, p_data - 6) ini, p_data fim),
  ontem as (select (case extract(isodow from p_data)::int when 1 then p_data - 3 when 7 then p_data - 2 else p_data - 1 end) d),
  a1 as (
    select 'atencao', 'sem_presenca', c.id, null::uuid, c.nome_completo || ' está sem presença registrada hoje'
    from col c where extract(isodow from p_data) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = p_data)
  ), a2 as (
    select case when p.status = 'ausente' then 'critico' else 'atencao' end,
           case when p.status = 'ausente' then 'ausente' else 'atraso' end, c.id, p.id,
           c.nome_completo || case when p.status = 'ausente' then ' faltou hoje sem justificativa' else ' chegou atrasado hoje' || coalesce(' (' || to_char(p.hora_entrada, 'HH24:MI') || ')', '') end
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data = p_data and p.status in ('ausente','atrasado')
  ), a3 as (
    select 'critico', 'atrasos_recorrentes', c.id, null::uuid,
           c.nome_completo || ' tem ' || count(*) || ' atrasos nos últimos 30 dias'
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data between p_data - 29 and p_data and p.status = 'atrasado'
    group by c.id, c.nome_completo having count(*) >= 3
  ), a4 as (
    select 'atencao', 'treinamento_nao_realizado', null::uuid, t.id,
           'O treinamento "' || t.nome || '" de ' || to_char(t.inicio, 'DD/MM') || ' não foi marcado como realizado'
    from public.treinamentos t where t.status = 'planejado' and t.inicio::date < p_data and t.inicio::date >= p_data - 30
  ), a5 as (
    select 'atencao', 'ausencia_treinamento', tp.colaborador_id, t.id,
           c.nome_completo || ' faltou ao treinamento "' || t.nome || '" (' || to_char(t.inicio, 'DD/MM') || ')'
    from public.treinamento_participantes tp join public.treinamentos t on t.id = tp.treinamento_id
    join col c on c.id = tp.colaborador_id
    where tp.presenca = 'ausente' and tp.obrigatorio and t.inicio::date between p_data - 14 and p_data
  ), d as (
    select x.* from semana s, public.desempenho_colaboradores(s.ini, s.fim) x
  ), a6 as (
    select 'critico', 'sdr_prospeccao_baixa', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || round(d.prospeccoes / m.meta * 100) || '% da meta de prospecção da semana'
    from d cross join lateral (select public.meta_para(d.colaborador_id, 'prospeccoes', s.ini, s.fim) meta from semana s) m
    where d.funcao = 'sdr' and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao = 'sdr' and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao in ('closer','vendedor') and d.semaforo = 'vermelho'
  ), a9 as (
    select 'atencao', 'comparecimento_baixo', c.id, null::uuid,
           c.nome_completo || ' tem ' || round(100.0 * count(*) filter (where r.status = 'realizada') / count(*)) || '% de comparecimento nas reuniões dos últimos 30 dias'
    from public.reunioes r join col c on c.id in (r.sdr_id, r.closer_id)
    where r.data_hora::date between p_data - 29 and p_data and r.status in ('realizada','no_show')
    group by c.id, c.nome_completo
    having count(*) >= 5 and count(*) filter (where r.status = 'realizada')::numeric / count(*) < 0.7
  ), a10 as (
    select 'atencao', 'queda_produtividade', c.id, null::uuid,
           c.nome_completo || ' caiu de ' || ant.v || ' para ' || atual.v || ' prospecções (últimos 7 dias contra os 7 anteriores)'
    from col c
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 6, p_data) v) atual
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 13, p_data - 7) v) ant
    where c.funcao = 'sdr' and ant.v >= 50 and atual.v < ant.v * 0.7
  ), a11 as (
    select 'critico', 'plano_vencido', r.colaborador_id, r.id,
           'O ' || case r.tipo when 'pdi' then 'PDI' else 'plano de ação' end || ' "' || r.titulo || '" de ' || c.nome_completo || ' venceu em ' || to_char(r.prazo, 'DD/MM')
    from public.registros_lider r join public.colaboradores c on c.id = r.colaborador_id
    where r.tipo in ('plano_acao','pdi') and r.status in ('aberto','em_andamento') and r.prazo < p_data
  ), a12 as (
    -- SDR trabalhou no último dia útil e não lançou nenhuma prospecção
    select 'atencao', 'sem_prospeccao', c.id, null::uuid,
           c.nome_completo || ' não lançou prospecção em ' || to_char(o.d, 'DD/MM')
    from col c cross join ontem o
    where c.funcao = 'sdr'
      and exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = o.d and p.status in ('presente','atrasado'))
      and not exists (select 1 from public.atividades_diarias a where a.colaborador_id = c.id and a.data = o.d)
  ), a13 as (
    -- Faltas nos encontros da rotina (daily, treinamento semanal…)
    select 'atencao', 'faltas_rotina', c.id, null::uuid,
           c.nome_completo || ' faltou a ' || count(*) || ' encontros da rotina nos últimos 14 dias'
    from public.ritual_presencas rp join col c on c.id = rp.colaborador_id
    where rp.status = 'ausente' and rp.data between p_data - 13 and p_data
    group by c.id, c.nome_completo having count(*) >= 2
  ), a14 as (
    -- Reuniões que já passaram e continuam como agendada/confirmada
    select 'atencao', 'reuniao_sem_status', coalesce(r.closer_id, r.sdr_id), r.id,
           'A reunião com ' || r.lead_nome || ' de ' || to_char(r.data_hora, 'DD/MM HH24:MI') || ' ainda está sem status (realizada, no-show ou cancelada)'
    from public.reunioes r
    where r.status in ('agendada','confirmada') and r.data_hora::date < p_data and r.data_hora::date >= p_data - 30
  )
  select * from a1 union all select * from a2 union all select * from a3 union all select * from a4
  union all select * from a5 union all select * from a6 union all select * from a7 union all select * from a8
  union all select * from a9 union all select * from a10 union all select * from a11 union all select * from a12
  union all select * from a13 union all select * from a14
$$;
grant execute on function public.alertas(date) to authenticated;


-- ===== 0007_gestao_lider.sql =====
-- =====================================================================
-- Etapa 5 — gestão do líder
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- Acompanhamento com mudança de status atualiza o registro (ex.: plano de ação concluído)
create or replace function public.tg_historico_status() returns trigger
language plpgsql as $$
begin
  if new.status_novo is not null then
    update public.registros_lider set status = new.status_novo where id = new.registro_id and status <> new.status_novo;
  end if;
  return new;
end $$;

drop trigger if exists registros_hist_status on public.registros_lider_historico;
create trigger registros_hist_status after insert on public.registros_lider_historico
  for each row execute function public.tg_historico_status();

-- O histórico de acompanhamento é permanente: quem escreveu não apaga nem edita
drop policy if exists rlh_excluir on public.registros_lider_historico;
create policy rlh_excluir on public.registros_lider_historico for delete to authenticated using (public.eh_gestor());

-- Resumo dos acompanhamentos (para o painel do líder e relatórios)
create or replace function public.resumo_lideranca(p_data date default current_date)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'abertos', count(*) filter (where status in ('aberto','em_andamento')),
    'vencidos', count(*) filter (where status in ('aberto','em_andamento') and prazo < p_data),
    'vencem_7_dias', count(*) filter (where status in ('aberto','em_andamento') and prazo between p_data and p_data + 7),
    'concluidos_30_dias', count(*) filter (where status = 'concluido' and concluido_em >= p_data - 30),
    'feedbacks_30_dias', count(*) filter (where tipo in ('feedback','reconhecimento','ponto_melhoria') and criado_em >= p_data - 30)
  )
  from public.registros_lider
$$;
grant execute on function public.resumo_lideranca(date) to authenticated;


-- ===== 0008_gestao_semanal.sql =====
-- =====================================================================
-- Gestão Semanal: ritos de segunda a sexta, registro de cada rito por equipe,
-- observação do dia, decisões e o administrador do sistema (quem edita os ritos).
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- ---------- Administrador do sistema ----------
alter table public.colaboradores add column if not exists admin_sistema boolean not null default false;

-- O gestor mais antigo (quem criou o sistema) vira administrador, se ainda não houver nenhum
update public.colaboradores set admin_sistema = true
where id = (select id from public.colaboradores where nivel_acesso = 'gestor' and ativo order by criado_em limit 1)
  and not exists (select 1 from public.colaboradores where admin_sistema);

-- Num banco novo, o primeiro cadastro vira gestor E administrador do sistema
create or replace function public.tg_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_colab uuid;
begin
  select id into v_colab from public.colaboradores
   where lower(email) = lower(new.email) and user_id is null and ativo
   limit 1;
  if v_colab is not null then
    update public.colaboradores set user_id = new.id where id = v_colab;
    return new;
  end if;
  if not exists (select 1 from public.colaboradores where nivel_acesso = 'gestor' and ativo) then
    insert into public.colaboradores (user_id, nome_completo, email, funcao, nivel_acesso, cargo, data_admissao, admin_sistema)
    values (new.id,
            coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome_completo'), ''), split_part(new.email, '@', 1)),
            new.email, 'gestor', 'gestor', 'Gestor comercial', current_date,
            not exists (select 1 from public.colaboradores where admin_sistema));
    return new;
  end if;
  raise exception 'CADASTRO_NAO_AUTORIZADO: este e-mail não foi cadastrado pelo gestor.';
end $$;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select admin_sistema from public.colaboradores where user_id = auth.uid() and ativo), false)
$$;

-- Só o administrador muda quem é administrador (além das regras de acesso que já existiam)
create or replace function public.tg_campos_protegidos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.admin_sistema is distinct from old.admin_sistema and not public.eh_admin() then
    raise exception 'SEM_PERMISSAO: só o administrador do sistema define outros administradores.';
  end if;
  if not public.eh_gestor() and auth.uid() is not null and (
       new.user_id is distinct from old.user_id or
       new.nivel_acesso is distinct from old.nivel_acesso or
       new.email is distinct from old.email) then
    raise exception 'SEM_PERMISSAO: só o gestor altera acesso, e-mail e login.';
  end if;
  return new;
end $$;

-- ---------- Quem enxerga e quem gere cada equipe ----------
-- Gestor: todas. Supervisor: as equipes que supervisiona. Colaborador: só vê a própria equipe.
create or replace function public.pode_ver_equipe(p_equipe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.meu_nivel() = 'gestor' then true
    when public.meu_nivel() is null then false
    else exists (select 1 from public.equipes e where e.id = p_equipe and e.supervisor_id = public.meu_colaborador_id())
      or exists (select 1 from public.colaboradores c where c.id = public.meu_colaborador_id() and c.equipe_id = p_equipe)
  end
$$;

create or replace function public.pode_gerir_equipe(p_equipe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.meu_nivel() = 'gestor' then true
    when public.meu_nivel() = 'supervisor' then
      exists (select 1 from public.equipes e where e.id = p_equipe and e.supervisor_id = public.meu_colaborador_id())
    else false
  end
$$;

-- ---------- Modelo dos ritos (o que o admin edita com o lápis) ----------
create table if not exists public.ritos_modelo (
  dia_semana smallint primary key check (dia_semana between 1 and 5),
  nome text not null check (length(trim(nome)) between 2 and 60),
  objetivo text not null check (length(objetivo) <= 300),
  guia text[] not null default '{}',                 -- passos do "Como fazer este rito"
  campos jsonb not null default '[]'::jsonb,         -- [{ "id": "c1", "rotulo": "Foco da semana" }, ...]
  atualizado_por uuid references public.colaboradores(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  check (jsonb_typeof(campos) = 'array')
);

insert into public.ritos_modelo (dia_semana, nome, objetivo, guia, campos) values
(1, 'Kick-off',
 'Abrir a semana com o plano que a sexta deixou e as metas de cada pessoa.',
 array['Confira o plano que a sexta deixou: ele já vem preenchido abaixo, não precisa escrever de novo.',
       'Defina as metas da semana de cada pessoa na aba Metas de Resultados.',
       'Confirme o foco com o time e registre só o que mudou desde sexta.'],
 '[{"id":"c1","rotulo":"Foco da semana"},{"id":"c2","rotulo":"O que o time combinou entregar"},{"id":"c3","rotulo":"O que mudou desde sexta"},{"id":"c4","rotulo":"Próximo passo: o que você vai conferir até sexta"}]'),
(2, 'Roleplay',
 'Treinar com o time um ponto que está travando as vendas.',
 array['Escolha a objeção ou etapa que mais travou na semana (veja os motivos de perda em Vendas).',
       'Faça o roleplay em duplas, com uma pessoa no papel do cliente.',
       'Registre o que funcionou e quem precisa de reforço.'],
 '[{"id":"c1","rotulo":"Ponto treinado"},{"id":"c2","rotulo":"O que funcionou"},{"id":"c3","rotulo":"Quem precisa de reforço e em quê"},{"id":"c4","rotulo":"Próximo passo"}]'),
(3, 'Ajuste da operação',
 'Dia crítico: decidir o que muda ou o que mantém para a semana terminar melhor.',
 array['Olhe os números da semana até aqui (Painel e Metas e performance).',
       'Decida com o time o que muda e o que se mantém até sexta.',
       'Registre a decisão abaixo, com responsável e prazo.'],
 '[{"id":"c1","rotulo":"Leitura dos números até aqui"},{"id":"c2","rotulo":"O que muda e o que se mantém"},{"id":"c3","rotulo":"Responsável e prazo"},{"id":"c4","rotulo":"Próximo passo"}]'),
(4, 'Casos e melhoria do grupo',
 'Tratar os casos da semana e firmar o compromisso do grupo.',
 array['Traga 2 ou 3 casos reais da semana, ganhos e perdas.',
       'Discuta com o grupo o que cada caso ensina.',
       'Feche um compromisso do grupo até sexta.'],
 '[{"id":"c1","rotulo":"Casos tratados"},{"id":"c2","rotulo":"O que o grupo aprendeu"},{"id":"c3","rotulo":"Compromisso do grupo"},{"id":"c4","rotulo":"Próximo passo"}]'),
(5, 'Fechamento da semana',
 'Fechar a semana contra o que foi combinado na segunda e deixar pronto o plano da próxima.',
 array['Compare o resultado com o combinado da segunda (aparece abaixo).',
       'Reconheça quem se destacou e registre o que ficou para trás.',
       'Deixe o foco e o combinado da próxima semana: eles chegam prontos no kick-off.'],
 '[{"id":"c1","rotulo":"Resultado contra o combinado"},{"id":"c2","rotulo":"Destaques da semana"},{"id":"c3","rotulo":"O que ficou para trás"},{"id":"c4","rotulo":"Foco da próxima semana"},{"id":"c5","rotulo":"Combinado da próxima semana"}]')
on conflict (dia_semana) do nothing;

-- ---------- Registro de cada rito, por equipe e semana ----------
create table if not exists public.ritos_registro (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),   -- segunda-feira da semana
  dia_semana smallint not null check (dia_semana between 1 and 5),
  respostas jsonb not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  registrado_por uuid references public.colaboradores(id) on delete set null,
  feito_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (equipe_id, semana, dia_semana)
);

create table if not exists public.observacoes_dia (
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  data date not null,
  texto text not null check (length(trim(texto)) between 1 and 2000),
  registrado_por uuid references public.colaboradores(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (equipe_id, data)
);

create table if not exists public.decisoes (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  data date not null default current_date,
  dia_semana smallint check (dia_semana between 1 and 5),     -- rito em que foi tomada (opcional)
  texto text not null check (length(trim(texto)) between 3 and 500),
  responsavel text check (responsavel is null or length(responsavel) <= 120),
  prazo date,
  status text not null default 'aberta' check (status in ('aberta','cumprida','cancelada')),
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists decisoes_equipe_idx on public.decisoes (equipe_id, data desc);

-- Quem registrou e quando
create or replace function public.tg_semanal_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'ritos_modelo' then
    new.atualizado_por := coalesce(public.meu_colaborador_id(), new.atualizado_por);
  elsif tg_table_name = 'decisoes' then
    if tg_op = 'INSERT' then new.criado_por := coalesce(public.meu_colaborador_id(), new.criado_por); end if;
  else
    new.registrado_por := coalesce(public.meu_colaborador_id(), new.registrado_por);
  end if;
  new.atualizado_em := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ritos_modelo','ritos_registro','observacoes_dia','decisoes'] loop
    execute format('drop trigger if exists %I_autor on public.%I', t, t);
    execute format('create trigger %I_autor before insert or update on public.%I for each row execute function public.tg_semanal_autor()', t, t);
    execute format('drop trigger if exists %I_auditoria on public.%I', t, t);
    execute format('create trigger %I_auditoria after insert or update or delete on public.%I for each row execute function public.tg_auditoria()', t, t);
  end loop;
end $$;

-- ---------- Permissões ----------
alter table public.ritos_modelo enable row level security;
alter table public.ritos_registro enable row level security;
alter table public.observacoes_dia enable row level security;
alter table public.decisoes enable row level security;

drop policy if exists rm_ler on public.ritos_modelo;
drop policy if exists rm_admin on public.ritos_modelo;
create policy rm_ler on public.ritos_modelo for select to authenticated using (public.meu_nivel() is not null);
create policy rm_admin on public.ritos_modelo for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists rr_ler on public.ritos_registro;
drop policy if exists rr_gerir on public.ritos_registro;
create policy rr_ler on public.ritos_registro for select to authenticated using (public.pode_ver_equipe(equipe_id));
create policy rr_gerir on public.ritos_registro for all to authenticated using (public.pode_gerir_equipe(equipe_id)) with check (public.pode_gerir_equipe(equipe_id));

drop policy if exists od_ler on public.observacoes_dia;
drop policy if exists od_gerir on public.observacoes_dia;
create policy od_ler on public.observacoes_dia for select to authenticated using (public.pode_ver_equipe(equipe_id));
create policy od_gerir on public.observacoes_dia for all to authenticated using (public.pode_gerir_equipe(equipe_id)) with check (public.pode_gerir_equipe(equipe_id));

drop policy if exists dec_ler on public.decisoes;
drop policy if exists dec_gerir on public.decisoes;
create policy dec_ler on public.decisoes for select to authenticated using (public.pode_ver_equipe(equipe_id));
create policy dec_gerir on public.decisoes for all to authenticated using (public.pode_gerir_equipe(equipe_id)) with check (public.pode_gerir_equipe(equipe_id));

grant select, update on public.ritos_modelo to authenticated;
grant select, insert, update, delete on public.ritos_registro, public.observacoes_dia, public.decisoes to authenticated;
grant execute on function public.eh_admin(), public.pode_ver_equipe(uuid), public.pode_gerir_equipe(uuid) to authenticated;


-- ===== 0009_operacao_colaborador.sql =====
-- =====================================================================
-- Operação do colaborador: campo livre (ex.: cliente ou frente em que a pessoa atua),
-- usado no cadastro e na pesquisa da tela Admin. Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter table public.colaboradores add column if not exists operacao text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'colaboradores_operacao_tamanho') then
    alter table public.colaboradores
      add constraint colaboradores_operacao_tamanho check (operacao is null or length(operacao) <= 120);
  end if;
end $$;

create index if not exists colaboradores_operacao_idx on public.colaboradores (lower(operacao));


-- ===== 0010_canais_metas_painel.sql =====
-- =====================================================================
-- Canais de prospecção (WhatsApp, e-mail, LinkedIn) e metas de time dos painéis
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter table public.atividades_diarias add column if not exists whatsapp int not null default 0;
alter table public.atividades_diarias add column if not exists email int not null default 0;
alter table public.atividades_diarias add column if not exists linkedin int not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'atividades_canais_positivos') then
    alter table public.atividades_diarias
      add constraint atividades_canais_positivos check (whatsapp >= 0 and email >= 0 and linkedin >= 0);
  end if;
end $$;

-- Meta total do time em cada painel (valor por mês; o painel proporcionaliza para semana e dia)
create table if not exists public.metas_painel (
  chave text primary key check (chave in ('sdr_reunioes_feitas', 'vendas_faturamento')),
  valor numeric(14,2) not null check (valor > 0),
  atualizado_por uuid references public.colaboradores(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

alter table public.metas_painel enable row level security;
drop policy if exists mp_ler on public.metas_painel;
drop policy if exists mp_gestor on public.metas_painel;
create policy mp_ler on public.metas_painel for select to authenticated using (public.meu_nivel() is not null);
create policy mp_gestor on public.metas_painel for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
grant select, insert, update, delete on public.metas_painel to authenticated;

drop trigger if exists metas_painel_autor on public.metas_painel;
create trigger metas_painel_autor before insert or update on public.metas_painel
  for each row execute function public.tg_semanal_autor();
drop trigger if exists metas_painel_auditoria on public.metas_painel;
create trigger metas_painel_auditoria after insert or update or delete on public.metas_painel
  for each row execute function public.tg_auditoria();

-- O autor da meta do painel é gravado pela mesma função dos ritos (campo atualizado_por)
create or replace function public.tg_semanal_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name in ('ritos_modelo', 'metas_painel') then
    new.atualizado_por := coalesce(public.meu_colaborador_id(), new.atualizado_por);
  elsif tg_table_name = 'decisoes' then
    if tg_op = 'INSERT' then new.criado_por := coalesce(public.meu_colaborador_id(), new.criado_por); end if;
  else
    new.registrado_por := coalesce(public.meu_colaborador_id(), new.registrado_por);
  end if;
  new.atualizado_em := now();
  return new;
end $$;


-- ===== 0011_agenda_interna.sql =====
-- =====================================================================
-- Agenda interna: reuniões da equipe e lembretes do gestor.
-- Fica separada das reuniões com leads, então não entra em nenhum número de vendas.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.compromissos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'equipe' check (tipo in ('equipe', 'lembrete')),
  titulo text not null check (length(trim(titulo)) between 2 and 120),
  data_hora timestamptz not null,
  local text check (local is null or length(local) <= 200),            -- sala ou link da chamada
  participantes text check (participantes is null or length(participantes) <= 500),
  observacoes text check (observacoes is null or length(observacoes) <= 1000),
  concluido boolean not null default false,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists compromissos_data_idx on public.compromissos (data_hora);

-- Quem criou (gravado pelo banco)
create or replace function public.tg_compromisso_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.criado_por := coalesce(public.meu_colaborador_id(), new.criado_por); end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists compromissos_autor on public.compromissos;
create trigger compromissos_autor before insert or update on public.compromissos
  for each row execute function public.tg_compromisso_autor();
drop trigger if exists compromissos_auditoria on public.compromissos;
create trigger compromissos_auditoria after insert or update or delete on public.compromissos
  for each row execute function public.tg_auditoria();

-- Reunião da equipe: todos os líderes veem. Lembrete: só quem criou.
-- Gestor e supervisor criam; cada um altera o que criou (o gestor altera tudo).
alter table public.compromissos enable row level security;
drop policy if exists comp_ler on public.compromissos;
drop policy if exists comp_inserir on public.compromissos;
drop policy if exists comp_editar on public.compromissos;
drop policy if exists comp_excluir on public.compromissos;
create policy comp_ler on public.compromissos for select to authenticated using (
  criado_por = public.meu_colaborador_id() or (tipo = 'equipe' and public.eh_lider()));
create policy comp_inserir on public.compromissos for insert to authenticated with check (public.eh_lider());
create policy comp_editar on public.compromissos for update to authenticated
  using (criado_por = public.meu_colaborador_id() or (tipo = 'equipe' and public.eh_gestor()))
  with check (criado_por = public.meu_colaborador_id() or (tipo = 'equipe' and public.eh_gestor()));
create policy comp_excluir on public.compromissos for delete to authenticated
  using (criado_por = public.meu_colaborador_id() or (tipo = 'equipe' and public.eh_gestor()));
grant select, insert, update, delete on public.compromissos to authenticated;


-- ===== 0012_varias_operacoes.sql =====
-- =====================================================================
-- Várias operações por colaborador (SDR e vendedor atendem mais de um cliente)
-- e a operação de cada venda/reunião (para quem foi vendido).
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- 1) Lista de operações no cadastro
alter table public.colaboradores add column if not exists operacoes text[] not null default '{}';

-- Quem já tinha uma operação no campo antigo passa a tê-la na lista
update public.colaboradores
   set operacoes = array[trim(operacao)]
 where operacao is not null and trim(operacao) <> '' and cardinality(operacoes) = 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'colaboradores_operacoes_limite') then
    alter table public.colaboradores
      add constraint colaboradores_operacoes_limite check (cardinality(operacoes) <= 30);
  end if;
end $$;

create index if not exists colaboradores_operacoes_idx on public.colaboradores using gin (operacoes);

-- 2) Operação da venda / reunião
alter table public.reunioes add column if not exists operacao text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reunioes_operacao_tamanho') then
    alter table public.reunioes
      add constraint reunioes_operacao_tamanho check (operacao is null or length(operacao) <= 120);
  end if;
end $$;

create index if not exists reunioes_operacao_idx on public.reunioes (operacao) where operacao is not null;


-- ===== 0013_sugestao_semana.sql =====
-- =====================================================================
-- Sugestão da semana: na sexta, um resumo (feito pela IA) das dailys de
-- segunda a quinta, com onde o time teve mais dificuldade e o que fazer.
-- Fica guardado por equipe e semana. Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.sugestoes_semana (
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),   -- segunda-feira da semana
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'object'),
  modelo text,
  gerado_por uuid references public.colaboradores(id) on delete set null,
  gerado_em timestamptz not null default now(),
  primary key (equipe_id, semana)
);

alter table public.sugestoes_semana enable row level security;

drop policy if exists ss_ler on public.sugestoes_semana;
drop policy if exists ss_gerir on public.sugestoes_semana;
create policy ss_ler on public.sugestoes_semana for select to authenticated using (public.pode_ver_equipe(equipe_id));
create policy ss_gerir on public.sugestoes_semana for all to authenticated
  using (public.pode_gerir_equipe(equipe_id)) with check (public.pode_gerir_equipe(equipe_id));

grant select, insert, update, delete on public.sugestoes_semana to authenticated;
revoke all on public.sugestoes_semana from anon;

-- Quem gerou é sempre quem está logado
create or replace function public.tg_sugestao_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.gerado_por := public.meu_colaborador_id();
  new.gerado_em := now();
  return new;
end $$;

drop trigger if exists sugestao_autor on public.sugestoes_semana;
create trigger sugestao_autor before insert or update on public.sugestoes_semana
  for each row execute function public.tg_sugestao_autor();


-- ===== 0014_meta_semanal.sql =====
-- =====================================================================
-- Meta semanal de vendas por vendedor: alinhada individualmente, vale de
-- segunda 00:00 a sexta 23:59 e recomeça toda segunda (uma linha por semana).
-- Não entra no cálculo das metas mensais. Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.metas_semanais (
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),   -- segunda-feira da semana
  valor numeric(14,2) not null check (valor > 0),
  observacao text check (observacao is null or length(observacao) <= 500),
  definido_por uuid references public.colaboradores(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (colaborador_id, semana)
);

alter table public.metas_semanais enable row level security;

drop policy if exists ms_ler on public.metas_semanais;
drop policy if exists ms_gerir on public.metas_semanais;
-- Vê: o próprio vendedor e quem o lidera. Define: gestor, ou supervisor de quem ele lidera.
create policy ms_ler on public.metas_semanais for select to authenticated using (public.pode_ver(colaborador_id));
create policy ms_gerir on public.metas_semanais for all to authenticated
  using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));

grant select, insert, update, delete on public.metas_semanais to authenticated;
revoke all on public.metas_semanais from anon;

create or replace function public.tg_meta_semanal_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.definido_por := public.meu_colaborador_id();
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists meta_semanal_autor on public.metas_semanais;
create trigger meta_semanal_autor before insert or update on public.metas_semanais
  for each row execute function public.tg_meta_semanal_autor();

drop trigger if exists metas_semanais_auditoria on public.metas_semanais;
create trigger metas_semanais_auditoria after insert or update or delete on public.metas_semanais
  for each row execute function public.tg_auditoria();


-- ===== 0015_metas_sdr.sql =====
-- =====================================================================
-- Metas semanal e diária do SDR (reuniões feitas), alinhadas individualmente:
-- a semanal vale de segunda a sexta 23:59 e recomeça toda segunda;
-- a diária vale só para aquele dia. Não entram no cálculo das metas mensais.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.metas_sdr (
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  periodo text not null check (periodo in ('semanal', 'diaria')),
  inicio date not null,                     -- segunda-feira (semanal) ou o próprio dia (diária)
  valor integer not null check (valor > 0 and valor <= 10000),
  definido_por uuid references public.colaboradores(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (colaborador_id, periodo, inicio),
  check (periodo = 'diaria' or extract(isodow from inicio) = 1)
);

alter table public.metas_sdr enable row level security;

drop policy if exists msdr_ler on public.metas_sdr;
drop policy if exists msdr_gerir on public.metas_sdr;
-- Vê: o próprio SDR e quem o lidera. Define: gestor, ou supervisor de quem ele lidera.
create policy msdr_ler on public.metas_sdr for select to authenticated using (public.pode_ver(colaborador_id));
create policy msdr_gerir on public.metas_sdr for all to authenticated
  using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));

grant select, insert, update, delete on public.metas_sdr to authenticated;
revoke all on public.metas_sdr from anon;

-- Mesmo gatilho da meta semanal de vendas: guarda quem definiu e quando
create or replace function public.tg_meta_semanal_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.definido_por := public.meu_colaborador_id();
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists meta_sdr_autor on public.metas_sdr;
create trigger meta_sdr_autor before insert or update on public.metas_sdr
  for each row execute function public.tg_meta_semanal_autor();

drop trigger if exists metas_sdr_auditoria on public.metas_sdr;
create trigger metas_sdr_auditoria after insert or update or delete on public.metas_sdr
  for each row execute function public.tg_auditoria();


-- ===== 0016_kanban.sql =====
-- =====================================================================
-- Kanban do dia: metas e tarefas do dia em colunas
-- (A cumprir, Em andamento, Cumprido, Não cumprido).
-- Cartão sem responsável é do time todo. Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.kanban_cartoes (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  titulo text not null check (length(trim(titulo)) between 2 and 120),
  descricao text check (descricao is null or length(descricao) <= 1000),
  responsavel_id uuid references public.colaboradores(id) on delete cascade,  -- null = time todo
  status text not null default 'a_cumprir' check (status in ('a_cumprir', 'andamento', 'cumprido', 'nao_cumprido')),
  ordem integer not null default 0,
  criado_por uuid references public.colaboradores(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index if not exists kanban_data_idx on public.kanban_cartoes (data, status, ordem);
create index if not exists kanban_resp_idx on public.kanban_cartoes (responsavel_id);

alter table public.kanban_cartoes enable row level security;

drop policy if exists kb_ler on public.kanban_cartoes;
drop policy if exists kb_criar on public.kanban_cartoes;
drop policy if exists kb_mudar on public.kanban_cartoes;
drop policy if exists kb_apagar on public.kanban_cartoes;
-- Vê: cartões do time todo, os próprios e os de quem lidera
create policy kb_ler on public.kanban_cartoes for select to authenticated
  using (public.meu_nivel() is not null and (responsavel_id is null or public.pode_ver(responsavel_id)));
-- Cria e apaga: gestor e supervisor (supervisor só para quem lidera ou para o time)
create policy kb_criar on public.kanban_cartoes for insert to authenticated
  with check (public.eh_lider() and (responsavel_id is null or public.pode_gerir(responsavel_id)));
create policy kb_apagar on public.kanban_cartoes for delete to authenticated
  using (public.eh_lider() and (responsavel_id is null or public.pode_gerir(responsavel_id)));
-- Move: o líder, e a própria pessoa nos cartões dela (o gatilho abaixo deixa ela mudar só a coluna)
create policy kb_mudar on public.kanban_cartoes for update to authenticated
  using (
    (public.eh_lider() and (responsavel_id is null or public.pode_gerir(responsavel_id)))
    or responsavel_id = public.meu_colaborador_id()
  )
  with check (
    (public.eh_lider() and (responsavel_id is null or public.pode_gerir(responsavel_id)))
    or responsavel_id = public.meu_colaborador_id()
  );

grant select, insert, update, delete on public.kanban_cartoes to authenticated;
revoke all on public.kanban_cartoes from anon;

create or replace function public.tg_kanban() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := public.meu_colaborador_id();
    new.criado_em := now();
  else
    -- Quem não é líder só muda a coluna e a ordem do próprio cartão
    if not public.eh_lider() and (
      new.titulo is distinct from old.titulo or new.descricao is distinct from old.descricao
      or new.responsavel_id is distinct from old.responsavel_id or new.data is distinct from old.data
      or new.criado_por is distinct from old.criado_por
    ) then
      raise exception 'Você só pode mover o seu cartão de coluna.' using errcode = '42501';
    end if;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
  end if;
  new.atualizado_em := now();
  new.concluido_em := case when new.status = 'cumprido' then coalesce(case when tg_op = 'UPDATE' then old.concluido_em end, now()) end;
  return new;
end $$;

drop trigger if exists kanban_gatilho on public.kanban_cartoes;
create trigger kanban_gatilho before insert or update on public.kanban_cartoes
  for each row execute function public.tg_kanban();


-- ===== 0017_funcao_sdr_closer.sql =====
-- =====================================================================
-- Nova função "SDR/Closer": a pessoa prospecta e também fecha vendas.
-- Entra no Painel dos SDRs e em Vendas. As comparações usam texto
-- (funcao::text) para o arquivo rodar inteiro de uma vez no SQL Editor.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter type public.funcao add value if not exists 'sdr_closer';

-- metrica_principal (antes em 0001_estrutura.sql)
create or replace function public.metrica_principal(p_funcao public.funcao) returns text
language sql immutable as $$
  select case p_funcao::text when 'sdr' then 'reunioes_agendadas' when 'closer' then 'faturamento'
                       when 'vendedor' then 'faturamento' when 'sdr_closer' then 'faturamento' else null end
$$;

-- desempenho_colaboradores (antes em 0001_estrutura.sql)
create or replace function public.desempenho_colaboradores(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  dias_presente int, dias_ausente int, dias_atrasado int, dias_justificada int, dias_folga int,
  prospeccoes numeric, ligacoes numeric, contatos_efetivos numeric, mensagens numeric,
  leads_qualificados numeric, reunioes_agendadas numeric, reunioes_realizadas numeric,
  propostas numeric, vendas numeric, faturamento numeric,
  metrica_principal text, realizado_principal numeric, meta_principal numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with base as (
    select c.* from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer')
      and (p_equipe is null or c.equipe_id = p_equipe)
      and (p_colaborador is null or c.id = p_colaborador)
  ), calc as (
    select b.id, b.nome_completo, b.funcao, b.equipe_id,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'presente')::int as pres,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'ausente')::int as aus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'atrasado')::int as atr,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'justificada')::int as jus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'folga')::int as fol,
      public.metrica_realizada(b.id, 'prospeccoes', p_inicio, p_fim) as prosp,
      public.metrica_realizada(b.id, 'ligacoes', p_inicio, p_fim) as lig,
      public.metrica_realizada(b.id, 'contatos_efetivos', p_inicio, p_fim) as cont,
      public.metrica_realizada(b.id, 'mensagens', p_inicio, p_fim) as msg,
      public.metrica_realizada(b.id, 'leads_qualificados', p_inicio, p_fim) as lq,
      public.metrica_realizada(b.id, 'reunioes_agendadas', p_inicio, p_fim) as rag,
      public.metrica_realizada(b.id, 'reunioes_realizadas', p_inicio, p_fim) as rre,
      public.metrica_realizada(b.id, 'propostas', p_inicio, p_fim) as prop,
      public.metrica_realizada(b.id, 'vendas', p_inicio, p_fim) as ven,
      public.metrica_realizada(b.id, 'faturamento', p_inicio, p_fim) as fat,
      public.metrica_principal(b.funcao) as mp
    from base b
  ), comp as (
    select calc.*,
      public.metrica_realizada(id, mp, p_inicio, p_fim) as rp,
      public.meta_para(id, mp, p_inicio, p_fim) as mt
    from calc
  )
  select id, nome_completo, funcao, equipe_id, pres, aus, atr, jus, fol,
         prosp, lig, cont, msg, lq, rag, rre, prop, ven, fat,
         mp, rp, mt,
         case when mt > 0 then round(rp / mt * 100, 1) end,
         case when mt is null or mt = 0 then 'sem_meta'
              when rp / mt >= 1 then 'verde' when rp / mt >= 0.7 then 'amarelo' else 'vermelho' end
  from comp
$$;

-- desempenho_sdr (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_sdr(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, equipe_id uuid,
  prospeccoes numeric, ligacoes numeric, ligacoes_atendidas numeric, mensagens numeric, contatos_efetivos numeric,
  leads_trabalhados numeric, leads_qualificados numeric,
  reunioes_agendadas bigint, reunioes_confirmadas bigint, reunioes_realizadas bigint, no_show bigint, reunioes_perdidas bigint,
  taxa_conexao numeric, taxa_conversao numeric, taxa_comparecimento numeric,
  meta_prospeccoes numeric, meta_agendadas numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with sdr as (
    select c.id, c.nome_completo, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','sdr_closer') and (p_equipe is null or c.equipe_id = p_equipe)
  ), ativ as (
    select a.colaborador_id,
      sum(a.prospeccoes) prosp, sum(a.ligacoes) lig, sum(a.ligacoes_atendidas) lat, sum(a.mensagens) msg,
      sum(a.contatos_efetivos) cont, sum(a.leads_trabalhados) lt, sum(a.leads_qualificados) lq
    from public.atividades_diarias a where a.data between p_inicio and p_fim group by a.colaborador_id
  ), ag as (
    select r.sdr_id, count(*) n from public.reunioes r
    where r.agendada_em between p_inicio and p_fim and r.reuniao_origem_id is null group by r.sdr_id
  ), na_agenda as (
    select r.sdr_id,
      count(*) filter (where r.status in ('confirmada','realizada')) conf,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.status in ('no_show','cancelada')) perd
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.sdr_id
  ), base as (
    select s.id, s.nome_completo, s.equipe_id,
      coalesce(a.prosp,0) prosp, coalesce(a.lig,0) lig, coalesce(a.lat,0) lat, coalesce(a.msg,0) msg,
      coalesce(a.cont,0) cont, coalesce(a.lt,0) lt, coalesce(a.lq,0) lq,
      coalesce(g.n,0) agend, coalesce(n.conf,0) conf, coalesce(n.real,0) real, coalesce(n.ns,0) ns, coalesce(n.perd,0) perd,
      public.meta_para(s.id, 'prospeccoes', p_inicio, p_fim) mprosp,
      public.meta_para(s.id, 'reunioes_agendadas', p_inicio, p_fim) mag
    from sdr s
    left join ativ a on a.colaborador_id = s.id
    left join ag g on g.sdr_id = s.id
    left join na_agenda n on n.sdr_id = s.id
  )
  select id, nome_completo, equipe_id, prosp, lig, lat, msg, cont, lt, lq, agend, conf, real, ns, perd,
    case when lig > 0 then round(100.0 * lat / lig, 1) end,
    case when cont > 0 then round(100.0 * agend / cont, 1) end,
    case when real + ns > 0 then round(100.0 * real / (real + ns), 1) end,
    mprosp, mag,
    case when mag > 0 then round(100.0 * agend / mag, 1) end,
    case when mag is null or mag = 0 then 'sem_meta' when agend / mag >= 1 then 'verde' when agend / mag >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- desempenho_vendas (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_vendas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  reunioes_recebidas bigint, reunioes_realizadas bigint, no_show bigint, propostas bigint, negociacoes_abertas bigint,
  vendas bigint, vendas_perdidas bigint, faturamento numeric, ticket_medio numeric, taxa_conversao numeric,
  meta_faturamento numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with v as (
    select c.id, c.nome_completo, c.funcao, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('closer','vendedor','sdr_closer') and (p_equipe is null or c.equipe_id = p_equipe)
  ), r as (
    select r.closer_id,
      count(*) filter (where r.status not in ('cancelada','remarcada')) receb,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.proposta_enviada) prop,
      count(*) filter (where r.resultado = 'venda') ven,
      count(*) filter (where r.resultado = 'perdida') perd,
      coalesce(sum(r.valor) filter (where r.resultado = 'venda'), 0) fat
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.closer_id
  ), neg as (
    select r.closer_id, count(*) n from public.reunioes r
    where r.resultado in ('em_negociacao','proposta_enviada') and r.data_hora::date <= p_fim group by r.closer_id
  ), base as (
    select v.id, v.nome_completo, v.funcao, v.equipe_id,
      coalesce(r.receb,0) receb, coalesce(r.real,0) real, coalesce(r.ns,0) ns, coalesce(r.prop,0) prop,
      coalesce(n.n,0) neg, coalesce(r.ven,0) ven, coalesce(r.perd,0) perd, coalesce(r.fat,0) fat,
      public.meta_para(v.id, 'faturamento', p_inicio, p_fim) mfat
    from v left join r on r.closer_id = v.id left join neg n on n.closer_id = v.id
  )
  select id, nome_completo, funcao, equipe_id, receb, real, ns, prop, neg, ven, perd, fat,
    case when ven > 0 then round(fat / ven, 2) end,
    case when real > 0 then round(100.0 * ven / real, 1) end,
    mfat,
    case when mfat > 0 then round(100.0 * fat / mfat, 1) end,
    case when mfat is null or mfat = 0 then 'sem_meta' when fat / mfat >= 1 then 'verde' when fat / mfat >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- atingimento_metas (antes em 0006_metas_alertas.sql)
create or replace function public.atingimento_metas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  metrica text, realizado numeric, meta numeric, atingimento numeric, semaforo text)
language sql stable as $$
  select c.id, c.nome_completo, c.funcao, c.equipe_id, m.metrica, r.v, mt.v,
    round(100.0 * r.v / mt.v, 1),
    case when r.v / mt.v >= 1 then 'verde' when r.v / mt.v >= 0.7 then 'amarelo' else 'vermelho' end
  from public.colaboradores c
  cross join unnest(public.metricas_validas()) as m(metrica)
  cross join lateral (select public.meta_para(c.id, m.metrica, p_inicio, p_fim) as v) mt
  cross join lateral (select public.metrica_realizada(c.id, m.metrica, p_inicio, p_fim) as v) r
  where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer')
    and (p_equipe is null or c.equipe_id = p_equipe)
    and mt.v > 0
$$;

-- alertas (antes em 0006_metas_alertas.sql)
create or replace function public.alertas(p_data date default current_date)
returns table (severidade text, tipo text, colaborador_id uuid, referencia_id uuid, mensagem text)
language sql stable as $$
  with col as (select * from public.colaboradores where ativo and funcao <> 'gestor'),
  semana as (select greatest(date_trunc('week', p_data)::date, p_data - 6) ini, p_data fim),
  ontem as (select (case extract(isodow from p_data)::int when 1 then p_data - 3 when 7 then p_data - 2 else p_data - 1 end) d),
  a1 as (
    select 'atencao', 'sem_presenca', c.id, null::uuid, c.nome_completo || ' está sem presença registrada hoje'
    from col c where extract(isodow from p_data) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = p_data)
  ), a2 as (
    select case when p.status = 'ausente' then 'critico' else 'atencao' end,
           case when p.status = 'ausente' then 'ausente' else 'atraso' end, c.id, p.id,
           c.nome_completo || case when p.status = 'ausente' then ' faltou hoje sem justificativa' else ' chegou atrasado hoje' || coalesce(' (' || to_char(p.hora_entrada, 'HH24:MI') || ')', '') end
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data = p_data and p.status in ('ausente','atrasado')
  ), a3 as (
    select 'critico', 'atrasos_recorrentes', c.id, null::uuid,
           c.nome_completo || ' tem ' || count(*) || ' atrasos nos últimos 30 dias'
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data between p_data - 29 and p_data and p.status = 'atrasado'
    group by c.id, c.nome_completo having count(*) >= 3
  ), a4 as (
    select 'atencao', 'treinamento_nao_realizado', null::uuid, t.id,
           'O treinamento "' || t.nome || '" de ' || to_char(t.inicio, 'DD/MM') || ' não foi marcado como realizado'
    from public.treinamentos t where t.status = 'planejado' and t.inicio::date < p_data and t.inicio::date >= p_data - 30
  ), a5 as (
    select 'atencao', 'ausencia_treinamento', tp.colaborador_id, t.id,
           c.nome_completo || ' faltou ao treinamento "' || t.nome || '" (' || to_char(t.inicio, 'DD/MM') || ')'
    from public.treinamento_participantes tp join public.treinamentos t on t.id = tp.treinamento_id
    join col c on c.id = tp.colaborador_id
    where tp.presenca = 'ausente' and tp.obrigatorio and t.inicio::date between p_data - 14 and p_data
  ), d as (
    select x.* from semana s, public.desempenho_colaboradores(s.ini, s.fim) x
  ), a6 as (
    select 'critico', 'sdr_prospeccao_baixa', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || round(d.prospeccoes / m.meta * 100) || '% da meta de prospecção da semana'
    from d cross join lateral (select public.meta_para(d.colaborador_id, 'prospeccoes', s.ini, s.fim) meta from semana s) m
    where d.funcao::text in ('sdr','sdr_closer') and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao::text in ('sdr','sdr_closer') and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao::text in ('closer','vendedor','sdr_closer') and d.semaforo = 'vermelho'
  ), a9 as (
    select 'atencao', 'comparecimento_baixo', c.id, null::uuid,
           c.nome_completo || ' tem ' || round(100.0 * count(*) filter (where r.status = 'realizada') / count(*)) || '% de comparecimento nas reuniões dos últimos 30 dias'
    from public.reunioes r join col c on c.id in (r.sdr_id, r.closer_id)
    where r.data_hora::date between p_data - 29 and p_data and r.status in ('realizada','no_show')
    group by c.id, c.nome_completo
    having count(*) >= 5 and count(*) filter (where r.status = 'realizada')::numeric / count(*) < 0.7
  ), a10 as (
    select 'atencao', 'queda_produtividade', c.id, null::uuid,
           c.nome_completo || ' caiu de ' || ant.v || ' para ' || atual.v || ' prospecções (últimos 7 dias contra os 7 anteriores)'
    from col c
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 6, p_data) v) atual
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 13, p_data - 7) v) ant
    where c.funcao::text in ('sdr','sdr_closer') and ant.v >= 50 and atual.v < ant.v * 0.7
  ), a11 as (
    select 'critico', 'plano_vencido', r.colaborador_id, r.id,
           'O ' || case r.tipo when 'pdi' then 'PDI' else 'plano de ação' end || ' "' || r.titulo || '" de ' || c.nome_completo || ' venceu em ' || to_char(r.prazo, 'DD/MM')
    from public.registros_lider r join public.colaboradores c on c.id = r.colaborador_id
    where r.tipo in ('plano_acao','pdi') and r.status in ('aberto','em_andamento') and r.prazo < p_data
  ), a12 as (
    -- SDR trabalhou no último dia útil e não lançou nenhuma prospecção
    select 'atencao', 'sem_prospeccao', c.id, null::uuid,
           c.nome_completo || ' não lançou prospecção em ' || to_char(o.d, 'DD/MM')
    from col c cross join ontem o
    where c.funcao::text in ('sdr','sdr_closer')
      and exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = o.d and p.status in ('presente','atrasado'))
      and not exists (select 1 from public.atividades_diarias a where a.colaborador_id = c.id and a.data = o.d)
  ), a13 as (
    -- Faltas nos encontros da rotina (daily, treinamento semanal…)
    select 'atencao', 'faltas_rotina', c.id, null::uuid,
           c.nome_completo || ' faltou a ' || count(*) || ' encontros da rotina nos últimos 14 dias'
    from public.ritual_presencas rp join col c on c.id = rp.colaborador_id
    where rp.status = 'ausente' and rp.data between p_data - 13 and p_data
    group by c.id, c.nome_completo having count(*) >= 2
  ), a14 as (
    -- Reuniões que já passaram e continuam como agendada/confirmada
    select 'atencao', 'reuniao_sem_status', coalesce(r.closer_id, r.sdr_id), r.id,
           'A reunião com ' || r.lead_nome || ' de ' || to_char(r.data_hora, 'DD/MM HH24:MI') || ' ainda está sem status (realizada, no-show ou cancelada)'
    from public.reunioes r
    where r.status in ('agendada','confirmada') and r.data_hora::date < p_data and r.data_hora::date >= p_data - 30
  )
  select * from a1 union all select * from a2 union all select * from a3 union all select * from a4
  union all select * from a5 union all select * from a6 union all select * from a7 union all select * from a8
  union all select * from a9 union all select * from a10 union all select * from a11 union all select * from a12
  union all select * from a13 union all select * from a14
$$;



-- ===== 0018_papel_por_operacao.sql =====
-- =====================================================================
-- Papel em cada operação: a mesma pessoa pode ser closer numa operação
-- e SDR em outra. Guarda { "Cliente Alfa": "closer", "Cliente Beta": "sdr" }.
-- A função da pessoa (SDR, Closer ou SDR/Closer) passa a seguir esses papéis.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter table public.colaboradores add column if not exists papeis_operacao jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'colaboradores_papeis_operacao_objeto') then
    alter table public.colaboradores
      add constraint colaboradores_papeis_operacao_objeto check (jsonb_typeof(papeis_operacao) = 'object');
  end if;
end $$;

-- Só aceita os papéis sdr e closer
create or replace function public.papeis_validos(p jsonb) returns boolean
language sql immutable as $$
  select not exists (select 1 from jsonb_each_text(coalesce(p, '{}'::jsonb)) e where e.value not in ('sdr', 'closer'))
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'colaboradores_papeis_operacao_validos') then
    alter table public.colaboradores
      add constraint colaboradores_papeis_operacao_validos check (public.papeis_validos(papeis_operacao));
  end if;
end $$;


-- ===== 0019_inside_sales.sql =====
-- =====================================================================
-- Nova função "Inside Sales": prospecta e fecha a própria venda (ciclo completo).
-- Entra no Painel dos SDRs e em Vendas, e pode ser o papel numa operação.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter type public.funcao add value if not exists 'inside_sales';

-- Papéis aceitos em cada operação
create or replace function public.papeis_validos(p jsonb) returns boolean
language sql immutable as $$
  select not exists (select 1 from jsonb_each_text(coalesce(p, '{}'::jsonb)) e where e.value not in ('sdr', 'closer', 'inside_sales'))
$$;

-- metrica_principal (antes em 0001_estrutura.sql)
create or replace function public.metrica_principal(p_funcao public.funcao) returns text
language sql immutable as $$
  select case p_funcao::text when 'sdr' then 'reunioes_agendadas' when 'closer' then 'faturamento'
                       when 'vendedor' then 'faturamento' when 'sdr_closer' then 'faturamento' when 'inside_sales' then 'faturamento' else null end
$$;

-- desempenho_colaboradores (antes em 0001_estrutura.sql)
create or replace function public.desempenho_colaboradores(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  dias_presente int, dias_ausente int, dias_atrasado int, dias_justificada int, dias_folga int,
  prospeccoes numeric, ligacoes numeric, contatos_efetivos numeric, mensagens numeric,
  leads_qualificados numeric, reunioes_agendadas numeric, reunioes_realizadas numeric,
  propostas numeric, vendas numeric, faturamento numeric,
  metrica_principal text, realizado_principal numeric, meta_principal numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with base as (
    select c.* from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer','inside_sales')
      and (p_equipe is null or c.equipe_id = p_equipe)
      and (p_colaborador is null or c.id = p_colaborador)
  ), calc as (
    select b.id, b.nome_completo, b.funcao, b.equipe_id,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'presente')::int as pres,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'ausente')::int as aus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'atrasado')::int as atr,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'justificada')::int as jus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'folga')::int as fol,
      public.metrica_realizada(b.id, 'prospeccoes', p_inicio, p_fim) as prosp,
      public.metrica_realizada(b.id, 'ligacoes', p_inicio, p_fim) as lig,
      public.metrica_realizada(b.id, 'contatos_efetivos', p_inicio, p_fim) as cont,
      public.metrica_realizada(b.id, 'mensagens', p_inicio, p_fim) as msg,
      public.metrica_realizada(b.id, 'leads_qualificados', p_inicio, p_fim) as lq,
      public.metrica_realizada(b.id, 'reunioes_agendadas', p_inicio, p_fim) as rag,
      public.metrica_realizada(b.id, 'reunioes_realizadas', p_inicio, p_fim) as rre,
      public.metrica_realizada(b.id, 'propostas', p_inicio, p_fim) as prop,
      public.metrica_realizada(b.id, 'vendas', p_inicio, p_fim) as ven,
      public.metrica_realizada(b.id, 'faturamento', p_inicio, p_fim) as fat,
      public.metrica_principal(b.funcao) as mp
    from base b
  ), comp as (
    select calc.*,
      public.metrica_realizada(id, mp, p_inicio, p_fim) as rp,
      public.meta_para(id, mp, p_inicio, p_fim) as mt
    from calc
  )
  select id, nome_completo, funcao, equipe_id, pres, aus, atr, jus, fol,
         prosp, lig, cont, msg, lq, rag, rre, prop, ven, fat,
         mp, rp, mt,
         case when mt > 0 then round(rp / mt * 100, 1) end,
         case when mt is null or mt = 0 then 'sem_meta'
              when rp / mt >= 1 then 'verde' when rp / mt >= 0.7 then 'amarelo' else 'vermelho' end
  from comp
$$;

-- desempenho_sdr (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_sdr(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, equipe_id uuid,
  prospeccoes numeric, ligacoes numeric, ligacoes_atendidas numeric, mensagens numeric, contatos_efetivos numeric,
  leads_trabalhados numeric, leads_qualificados numeric,
  reunioes_agendadas bigint, reunioes_confirmadas bigint, reunioes_realizadas bigint, no_show bigint, reunioes_perdidas bigint,
  taxa_conexao numeric, taxa_conversao numeric, taxa_comparecimento numeric,
  meta_prospeccoes numeric, meta_agendadas numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with sdr as (
    select c.id, c.nome_completo, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','sdr_closer','inside_sales') and (p_equipe is null or c.equipe_id = p_equipe)
  ), ativ as (
    select a.colaborador_id,
      sum(a.prospeccoes) prosp, sum(a.ligacoes) lig, sum(a.ligacoes_atendidas) lat, sum(a.mensagens) msg,
      sum(a.contatos_efetivos) cont, sum(a.leads_trabalhados) lt, sum(a.leads_qualificados) lq
    from public.atividades_diarias a where a.data between p_inicio and p_fim group by a.colaborador_id
  ), ag as (
    select r.sdr_id, count(*) n from public.reunioes r
    where r.agendada_em between p_inicio and p_fim and r.reuniao_origem_id is null group by r.sdr_id
  ), na_agenda as (
    select r.sdr_id,
      count(*) filter (where r.status in ('confirmada','realizada')) conf,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.status in ('no_show','cancelada')) perd
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.sdr_id
  ), base as (
    select s.id, s.nome_completo, s.equipe_id,
      coalesce(a.prosp,0) prosp, coalesce(a.lig,0) lig, coalesce(a.lat,0) lat, coalesce(a.msg,0) msg,
      coalesce(a.cont,0) cont, coalesce(a.lt,0) lt, coalesce(a.lq,0) lq,
      coalesce(g.n,0) agend, coalesce(n.conf,0) conf, coalesce(n.real,0) real, coalesce(n.ns,0) ns, coalesce(n.perd,0) perd,
      public.meta_para(s.id, 'prospeccoes', p_inicio, p_fim) mprosp,
      public.meta_para(s.id, 'reunioes_agendadas', p_inicio, p_fim) mag
    from sdr s
    left join ativ a on a.colaborador_id = s.id
    left join ag g on g.sdr_id = s.id
    left join na_agenda n on n.sdr_id = s.id
  )
  select id, nome_completo, equipe_id, prosp, lig, lat, msg, cont, lt, lq, agend, conf, real, ns, perd,
    case when lig > 0 then round(100.0 * lat / lig, 1) end,
    case when cont > 0 then round(100.0 * agend / cont, 1) end,
    case when real + ns > 0 then round(100.0 * real / (real + ns), 1) end,
    mprosp, mag,
    case when mag > 0 then round(100.0 * agend / mag, 1) end,
    case when mag is null or mag = 0 then 'sem_meta' when agend / mag >= 1 then 'verde' when agend / mag >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- desempenho_vendas (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_vendas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  reunioes_recebidas bigint, reunioes_realizadas bigint, no_show bigint, propostas bigint, negociacoes_abertas bigint,
  vendas bigint, vendas_perdidas bigint, faturamento numeric, ticket_medio numeric, taxa_conversao numeric,
  meta_faturamento numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with v as (
    select c.id, c.nome_completo, c.funcao, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('closer','vendedor','sdr_closer','inside_sales') and (p_equipe is null or c.equipe_id = p_equipe)
  ), r as (
    select r.closer_id,
      count(*) filter (where r.status not in ('cancelada','remarcada')) receb,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.proposta_enviada) prop,
      count(*) filter (where r.resultado = 'venda') ven,
      count(*) filter (where r.resultado = 'perdida') perd,
      coalesce(sum(r.valor) filter (where r.resultado = 'venda'), 0) fat
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.closer_id
  ), neg as (
    select r.closer_id, count(*) n from public.reunioes r
    where r.resultado in ('em_negociacao','proposta_enviada') and r.data_hora::date <= p_fim group by r.closer_id
  ), base as (
    select v.id, v.nome_completo, v.funcao, v.equipe_id,
      coalesce(r.receb,0) receb, coalesce(r.real,0) real, coalesce(r.ns,0) ns, coalesce(r.prop,0) prop,
      coalesce(n.n,0) neg, coalesce(r.ven,0) ven, coalesce(r.perd,0) perd, coalesce(r.fat,0) fat,
      public.meta_para(v.id, 'faturamento', p_inicio, p_fim) mfat
    from v left join r on r.closer_id = v.id left join neg n on n.closer_id = v.id
  )
  select id, nome_completo, funcao, equipe_id, receb, real, ns, prop, neg, ven, perd, fat,
    case when ven > 0 then round(fat / ven, 2) end,
    case when real > 0 then round(100.0 * ven / real, 1) end,
    mfat,
    case when mfat > 0 then round(100.0 * fat / mfat, 1) end,
    case when mfat is null or mfat = 0 then 'sem_meta' when fat / mfat >= 1 then 'verde' when fat / mfat >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- atingimento_metas (antes em 0006_metas_alertas.sql)
create or replace function public.atingimento_metas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  metrica text, realizado numeric, meta numeric, atingimento numeric, semaforo text)
language sql stable as $$
  select c.id, c.nome_completo, c.funcao, c.equipe_id, m.metrica, r.v, mt.v,
    round(100.0 * r.v / mt.v, 1),
    case when r.v / mt.v >= 1 then 'verde' when r.v / mt.v >= 0.7 then 'amarelo' else 'vermelho' end
  from public.colaboradores c
  cross join unnest(public.metricas_validas()) as m(metrica)
  cross join lateral (select public.meta_para(c.id, m.metrica, p_inicio, p_fim) as v) mt
  cross join lateral (select public.metrica_realizada(c.id, m.metrica, p_inicio, p_fim) as v) r
  where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer','inside_sales')
    and (p_equipe is null or c.equipe_id = p_equipe)
    and mt.v > 0
$$;

-- alertas (antes em 0006_metas_alertas.sql)
create or replace function public.alertas(p_data date default current_date)
returns table (severidade text, tipo text, colaborador_id uuid, referencia_id uuid, mensagem text)
language sql stable as $$
  with col as (select * from public.colaboradores where ativo and funcao <> 'gestor'),
  semana as (select greatest(date_trunc('week', p_data)::date, p_data - 6) ini, p_data fim),
  ontem as (select (case extract(isodow from p_data)::int when 1 then p_data - 3 when 7 then p_data - 2 else p_data - 1 end) d),
  a1 as (
    select 'atencao', 'sem_presenca', c.id, null::uuid, c.nome_completo || ' está sem presença registrada hoje'
    from col c where extract(isodow from p_data) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = p_data)
  ), a2 as (
    select case when p.status = 'ausente' then 'critico' else 'atencao' end,
           case when p.status = 'ausente' then 'ausente' else 'atraso' end, c.id, p.id,
           c.nome_completo || case when p.status = 'ausente' then ' faltou hoje sem justificativa' else ' chegou atrasado hoje' || coalesce(' (' || to_char(p.hora_entrada, 'HH24:MI') || ')', '') end
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data = p_data and p.status in ('ausente','atrasado')
  ), a3 as (
    select 'critico', 'atrasos_recorrentes', c.id, null::uuid,
           c.nome_completo || ' tem ' || count(*) || ' atrasos nos últimos 30 dias'
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data between p_data - 29 and p_data and p.status = 'atrasado'
    group by c.id, c.nome_completo having count(*) >= 3
  ), a4 as (
    select 'atencao', 'treinamento_nao_realizado', null::uuid, t.id,
           'O treinamento "' || t.nome || '" de ' || to_char(t.inicio, 'DD/MM') || ' não foi marcado como realizado'
    from public.treinamentos t where t.status = 'planejado' and t.inicio::date < p_data and t.inicio::date >= p_data - 30
  ), a5 as (
    select 'atencao', 'ausencia_treinamento', tp.colaborador_id, t.id,
           c.nome_completo || ' faltou ao treinamento "' || t.nome || '" (' || to_char(t.inicio, 'DD/MM') || ')'
    from public.treinamento_participantes tp join public.treinamentos t on t.id = tp.treinamento_id
    join col c on c.id = tp.colaborador_id
    where tp.presenca = 'ausente' and tp.obrigatorio and t.inicio::date between p_data - 14 and p_data
  ), d as (
    select x.* from semana s, public.desempenho_colaboradores(s.ini, s.fim) x
  ), a6 as (
    select 'critico', 'sdr_prospeccao_baixa', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || round(d.prospeccoes / m.meta * 100) || '% da meta de prospecção da semana'
    from d cross join lateral (select public.meta_para(d.colaborador_id, 'prospeccoes', s.ini, s.fim) meta from semana s) m
    where d.funcao::text in ('sdr','sdr_closer','inside_sales') and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao::text in ('sdr','sdr_closer','inside_sales') and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao::text in ('closer','vendedor','sdr_closer','inside_sales') and d.semaforo = 'vermelho'
  ), a9 as (
    select 'atencao', 'comparecimento_baixo', c.id, null::uuid,
           c.nome_completo || ' tem ' || round(100.0 * count(*) filter (where r.status = 'realizada') / count(*)) || '% de comparecimento nas reuniões dos últimos 30 dias'
    from public.reunioes r join col c on c.id in (r.sdr_id, r.closer_id)
    where r.data_hora::date between p_data - 29 and p_data and r.status in ('realizada','no_show')
    group by c.id, c.nome_completo
    having count(*) >= 5 and count(*) filter (where r.status = 'realizada')::numeric / count(*) < 0.7
  ), a10 as (
    select 'atencao', 'queda_produtividade', c.id, null::uuid,
           c.nome_completo || ' caiu de ' || ant.v || ' para ' || atual.v || ' prospecções (últimos 7 dias contra os 7 anteriores)'
    from col c
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 6, p_data) v) atual
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 13, p_data - 7) v) ant
    where c.funcao::text in ('sdr','sdr_closer','inside_sales') and ant.v >= 50 and atual.v < ant.v * 0.7
  ), a11 as (
    select 'critico', 'plano_vencido', r.colaborador_id, r.id,
           'O ' || case r.tipo when 'pdi' then 'PDI' else 'plano de ação' end || ' "' || r.titulo || '" de ' || c.nome_completo || ' venceu em ' || to_char(r.prazo, 'DD/MM')
    from public.registros_lider r join public.colaboradores c on c.id = r.colaborador_id
    where r.tipo in ('plano_acao','pdi') and r.status in ('aberto','em_andamento') and r.prazo < p_data
  ), a12 as (
    -- SDR trabalhou no último dia útil e não lançou nenhuma prospecção
    select 'atencao', 'sem_prospeccao', c.id, null::uuid,
           c.nome_completo || ' não lançou prospecção em ' || to_char(o.d, 'DD/MM')
    from col c cross join ontem o
    where c.funcao::text in ('sdr','sdr_closer','inside_sales')
      and exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = o.d and p.status in ('presente','atrasado'))
      and not exists (select 1 from public.atividades_diarias a where a.colaborador_id = c.id and a.data = o.d)
  ), a13 as (
    -- Faltas nos encontros da rotina (daily, treinamento semanal…)
    select 'atencao', 'faltas_rotina', c.id, null::uuid,
           c.nome_completo || ' faltou a ' || count(*) || ' encontros da rotina nos últimos 14 dias'
    from public.ritual_presencas rp join col c on c.id = rp.colaborador_id
    where rp.status = 'ausente' and rp.data between p_data - 13 and p_data
    group by c.id, c.nome_completo having count(*) >= 2
  ), a14 as (
    -- Reuniões que já passaram e continuam como agendada/confirmada
    select 'atencao', 'reuniao_sem_status', coalesce(r.closer_id, r.sdr_id), r.id,
           'A reunião com ' || r.lead_nome || ' de ' || to_char(r.data_hora, 'DD/MM HH24:MI') || ' ainda está sem status (realizada, no-show ou cancelada)'
    from public.reunioes r
    where r.status in ('agendada','confirmada') and r.data_hora::date < p_data and r.data_hora::date >= p_data - 30
  )
  select * from a1 union all select * from a2 union all select * from a3 union all select * from a4
  union all select * from a5 union all select * from a6 union all select * from a7 union all select * from a8
  union all select * from a9 union all select * from a10 union all select * from a11 union all select * from a12
  union all select * from a13 union all select * from a14
$$;



-- ===== 0020_reunioes_em_lote.sql =====
-- =====================================================================
-- Reuniões lançadas em lote ("Registrar reuniões"): o líder informa quantas
-- reuniões a pessoa fez no dia, quantos no-shows etc. Cada reunião vira uma
-- linha (assim todos os painéis, metas e relatórios contam igual), e todas do
-- mesmo lançamento levam o mesmo lote_id, para dar para desfazer de uma vez.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter table public.reunioes add column if not exists lote_id uuid;
create index if not exists reunioes_lote_idx on public.reunioes (lote_id) where lote_id is not null;
  

-- ===== 0021_painel_so_time.sql =====
-- =====================================================================
-- Presença e números do painel contam só o time comercial:
-- gestores e supervisores não entram em "colaboradores", presença e "sem registro"
-- (antes o painel dizia, por exemplo, 0 de 13 quando os líderes não tinham presença).
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create or replace function public.resumo_operacao(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns jsonb language sql stable as $$
  with col as (
    select c.id from public.colaboradores c
    where c.ativo and c.funcao::text not in ('gestor', 'supervisor') and (p_equipe is null or c.equipe_id = p_equipe) and (p_colaborador is null or c.id = p_colaborador)
  ), pres as (
    select p.status, count(*) n from public.presencas p
    where p.data between p_inicio and p_fim and p.colaborador_id in (select id from col)
    group by p.status
  ), sem_registro as (
    select count(*) n from col
    cross join generate_series(p_inicio, least(p_fim, current_date), interval '1 day') d
    where extract(isodow from d) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = col.id and p.data = d::date)
  ), ativ as (
    select coalesce(sum(prospeccoes),0) prosp, coalesce(sum(ligacoes),0) lig, coalesce(sum(ligacoes_atendidas),0) lat,
           coalesce(sum(mensagens),0) msg, coalesce(sum(contatos_efetivos),0) cont,
           coalesce(sum(leads_trabalhados),0) lt, coalesce(sum(leads_qualificados),0) lq
    from public.atividades_diarias a
    where a.data between p_inicio and p_fim and a.colaborador_id in (select id from col)
  ), reun as (
    select * from public.reunioes r
    where r.sdr_id in (select id from col) or r.closer_id in (select id from col)
  ), reun_periodo as (
    select * from reun where data_hora::date between p_inicio and p_fim
  ), trein as (
    select t.id from public.treinamentos t
    where t.status = 'realizado' and t.inicio::date between p_inicio and p_fim
  ), part as (
    select tp.presenca from public.treinamento_participantes tp
    where tp.treinamento_id in (select id from trein) and tp.colaborador_id in (select id from col)
  ), desemp as (
    select * from public.desempenho_colaboradores(p_inicio, p_fim, p_equipe, p_colaborador)
  )
  select jsonb_build_object(
    'colaboradores', (select count(*) from col),
    'presentes', coalesce((select n from pres where status = 'presente'), 0),
    'atrasados', coalesce((select n from pres where status = 'atrasado'), 0),
    'ausentes', coalesce((select n from pres where status = 'ausente'), 0),
    'justificadas', coalesce((select n from pres where status = 'justificada'), 0),
    'folgas', coalesce((select n from pres where status = 'folga'), 0),
    'sem_registro', (select n from sem_registro),
    'treinamentos_realizados', (select count(*) from trein),
    'participacao_treinamentos', (select case when count(*) filter (where presenca <> 'pendente') > 0
        then round(100.0 * count(*) filter (where presenca = 'presente') / count(*) filter (where presenca <> 'pendente'), 1) end from part),
    'prospeccoes', (select prosp from ativ), 'ligacoes', (select lig from ativ), 'ligacoes_atendidas', (select lat from ativ),
    'mensagens', (select msg from ativ), 'contatos_efetivos', (select cont from ativ),
    'leads_trabalhados', (select lt from ativ), 'leads_qualificados', (select lq from ativ),
    'reunioes_agendadas', (select count(*) from reun where agendada_em between p_inicio and p_fim and reuniao_origem_id is null),
    'reunioes_confirmadas', (select count(*) from reun_periodo where status = 'confirmada'),
    'reunioes_realizadas', (select count(*) from reun_periodo where status = 'realizada'),
    'reunioes_canceladas', (select count(*) from reun_periodo where status = 'cancelada'),
    'reunioes_remarcadas', (select count(*) from reun_periodo where status = 'remarcada'),
    'no_show', (select count(*) from reun_periodo where status = 'no_show'),
    'taxa_comparecimento', (select case when count(*) filter (where status in ('realizada','no_show')) > 0
        then round(100.0 * count(*) filter (where status = 'realizada') / count(*) filter (where status in ('realizada','no_show')), 1) end from reun_periodo),
    'propostas', (select count(*) from reun_periodo where proposta_enviada),
    'negociacoes_abertas', (select count(*) from reun where resultado in ('em_negociacao','proposta_enviada')),
    'vendas', (select count(*) from reun_periodo where resultado = 'venda'),
    'vendas_perdidas', (select count(*) from reun_periodo where resultado = 'perdida'),
    'faturamento', (select coalesce(sum(valor),0) from reun_periodo where resultado = 'venda'),
    'ticket_medio', (select case when count(*) > 0 then round(sum(valor) / count(*), 2) end from reun_periodo where resultado = 'venda'),
    'taxa_conversao', (select case when count(*) filter (where status = 'realizada') > 0
        then round(100.0 * count(*) filter (where resultado = 'venda') / count(*) filter (where status = 'realizada'), 1) end from reun_periodo),
    'atingimento_metas', (select round(avg(least(atingimento, 200)), 1) from desemp where atingimento is not null),
    'semaforo', (select jsonb_build_object(
        'verde', count(*) filter (where semaforo = 'verde'),
        'amarelo', count(*) filter (where semaforo = 'amarelo'),
        'vermelho', count(*) filter (where semaforo = 'vermelho'),
        'sem_meta', count(*) filter (where semaforo = 'sem_meta')) from desemp)
  )
$$;
