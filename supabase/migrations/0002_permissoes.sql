-- =====================================================================
-- Acesso às tabelas para usuários logados.
-- Projetos novos do Supabase não liberam tabelas automaticamente.
-- Isto só abre a porta para quem está logado; quem vê o quê continua
-- decidido pelas regras de Row Level Security da migração 0001.
-- Visitantes sem login (papel anon) não recebem nenhum acesso.
-- =====================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Tabelas e funções criadas nas próximas etapas recebem o mesmo acesso
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

-- Garantia: visitante sem login não lê nada
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
