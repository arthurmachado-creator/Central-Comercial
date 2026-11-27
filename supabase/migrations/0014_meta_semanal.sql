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
