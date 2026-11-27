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
