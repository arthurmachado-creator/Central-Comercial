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
