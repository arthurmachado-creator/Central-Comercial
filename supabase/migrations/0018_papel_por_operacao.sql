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
