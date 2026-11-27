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
