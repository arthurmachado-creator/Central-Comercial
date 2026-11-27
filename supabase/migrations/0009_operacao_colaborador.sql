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
