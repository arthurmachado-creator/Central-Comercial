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
