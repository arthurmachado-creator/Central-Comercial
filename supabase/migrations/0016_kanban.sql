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
