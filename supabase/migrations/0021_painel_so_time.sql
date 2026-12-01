-- =====================================================================
-- Presença e números do painel contam só o time comercial:
-- gestores e supervisores não entram em "colaboradores", presença e "sem registro"
-- (antes o painel dizia, por exemplo, 0 de 13 quando os líderes não tinham presença).
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create or replace function public.resumo_operacao(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns jsonb language sql stable as $$
  with col as (
    select c.id from public.colaboradores c
    where c.ativo and c.funcao::text not in ('gestor', 'supervisor') and (p_equipe is null or c.equipe_id = p_equipe) and (p_colaborador is null or c.id = p_colaborador)
  ), pres as (
    select p.status, count(*) n from public.presencas p
    where p.data between p_inicio and p_fim and p.colaborador_id in (select id from col)
    group by p.status
  ), sem_registro as (
    select count(*) n from col
    cross join generate_series(p_inicio, least(p_fim, current_date), interval '1 day') d
    where extract(isodow from d) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = col.id and p.data = d::date)
  ), ativ as (
    select coalesce(sum(prospeccoes),0) prosp, coalesce(sum(ligacoes),0) lig, coalesce(sum(ligacoes_atendidas),0) lat,
           coalesce(sum(mensagens),0) msg, coalesce(sum(contatos_efetivos),0) cont,
           coalesce(sum(leads_trabalhados),0) lt, coalesce(sum(leads_qualificados),0) lq
    from public.atividades_diarias a
    where a.data between p_inicio and p_fim and a.colaborador_id in (select id from col)
  ), reun as (
    select * from public.reunioes r
    where r.sdr_id in (select id from col) or r.closer_id in (select id from col)
  ), reun_periodo as (
    select * from reun where data_hora::date between p_inicio and p_fim
  ), trein as (
    select t.id from public.treinamentos t
    where t.status = 'realizado' and t.inicio::date between p_inicio and p_fim
  ), part as (
    select tp.presenca from public.treinamento_participantes tp
    where tp.treinamento_id in (select id from trein) and tp.colaborador_id in (select id from col)
  ), desemp as (
    select * from public.desempenho_colaboradores(p_inicio, p_fim, p_equipe, p_colaborador)
  )
  select jsonb_build_object(
    'colaboradores', (select count(*) from col),
    'presentes', coalesce((select n from pres where status = 'presente'), 0),
    'atrasados', coalesce((select n from pres where status = 'atrasado'), 0),
    'ausentes', coalesce((select n from pres where status = 'ausente'), 0),
    'justificadas', coalesce((select n from pres where status = 'justificada'), 0),
    'folgas', coalesce((select n from pres where status = 'folga'), 0),
    'sem_registro', (select n from sem_registro),
    'treinamentos_realizados', (select count(*) from trein),
    'participacao_treinamentos', (select case when count(*) filter (where presenca <> 'pendente') > 0
        then round(100.0 * count(*) filter (where presenca = 'presente') / count(*) filter (where presenca <> 'pendente'), 1) end from part),
    'prospeccoes', (select prosp from ativ), 'ligacoes', (select lig from ativ), 'ligacoes_atendidas', (select lat from ativ),
    'mensagens', (select msg from ativ), 'contatos_efetivos', (select cont from ativ),
    'leads_trabalhados', (select lt from ativ), 'leads_qualificados', (select lq from ativ),
    'reunioes_agendadas', (select count(*) from reun where agendada_em between p_inicio and p_fim and reuniao_origem_id is null),
    'reunioes_confirmadas', (select count(*) from reun_periodo where status = 'confirmada'),
    'reunioes_realizadas', (select count(*) from reun_periodo where status = 'realizada'),
    'reunioes_canceladas', (select count(*) from reun_periodo where status = 'cancelada'),
    'reunioes_remarcadas', (select count(*) from reun_periodo where status = 'remarcada'),
    'no_show', (select count(*) from reun_periodo where status = 'no_show'),
    'taxa_comparecimento', (select case when count(*) filter (where status in ('realizada','no_show')) > 0
        then round(100.0 * count(*) filter (where status = 'realizada') / count(*) filter (where status in ('realizada','no_show')), 1) end from reun_periodo),
    'propostas', (select count(*) from reun_periodo where proposta_enviada),
    'negociacoes_abertas', (select count(*) from reun where resultado in ('em_negociacao','proposta_enviada')),
    'vendas', (select count(*) from reun_periodo where resultado = 'venda'),
    'vendas_perdidas', (select count(*) from reun_periodo where resultado = 'perdida'),
    'faturamento', (select coalesce(sum(valor),0) from reun_periodo where resultado = 'venda'),
    'ticket_medio', (select case when count(*) > 0 then round(sum(valor) / count(*), 2) end from reun_periodo where resultado = 'venda'),
    'taxa_conversao', (select case when count(*) filter (where status = 'realizada') > 0
        then round(100.0 * count(*) filter (where resultado = 'venda') / count(*) filter (where status = 'realizada'), 1) end from reun_periodo),
    'atingimento_metas', (select round(avg(least(atingimento, 200)), 1) from desemp where atingimento is not null),
    'semaforo', (select jsonb_build_object(
        'verde', count(*) filter (where semaforo = 'verde'),
        'amarelo', count(*) filter (where semaforo = 'amarelo'),
        'vermelho', count(*) filter (where semaforo = 'vermelho'),
        'sem_meta', count(*) filter (where semaforo = 'sem_meta')) from desemp)
  )
$$;
