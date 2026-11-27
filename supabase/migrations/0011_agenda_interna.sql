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
