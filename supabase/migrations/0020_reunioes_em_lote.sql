-- =====================================================================
-- Reuniões lançadas em lote ("Registrar reuniões"): o líder informa quantas
-- reuniões a pessoa fez no dia, quantos no-shows etc. Cada reunião vira uma
-- linha (assim todos os painéis, metas e relatórios contam igual), e todas do
-- mesmo lançamento levam o mesmo lote_id, para dar para desfazer de uma vez.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter table public.reunioes add column if not exists lote_id uuid;
create index if not exists reunioes_lote_idx on public.reunioes (lote_id) where lote_id is not null;
  