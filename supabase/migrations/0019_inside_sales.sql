-- =====================================================================
-- Nova função "Inside Sales": prospecta e fecha a própria venda (ciclo completo).
-- Entra no Painel dos SDRs e em Vendas, e pode ser o papel numa operação.
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

alter type public.funcao add value if not exists 'inside_sales';

-- Papéis aceitos em cada operação
create or replace function public.papeis_validos(p jsonb) returns boolean
language sql immutable as $$
  select not exists (select 1 from jsonb_each_text(coalesce(p, '{}'::jsonb)) e where e.value not in ('sdr', 'closer', 'inside_sales'))
$$;

-- metrica_principal (antes em 0001_estrutura.sql)
create or replace function public.metrica_principal(p_funcao public.funcao) returns text
language sql immutable as $$
  select case p_funcao::text when 'sdr' then 'reunioes_agendadas' when 'closer' then 'faturamento'
                       when 'vendedor' then 'faturamento' when 'sdr_closer' then 'faturamento' when 'inside_sales' then 'faturamento' else null end
$$;

-- desempenho_colaboradores (antes em 0001_estrutura.sql)
create or replace function public.desempenho_colaboradores(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  dias_presente int, dias_ausente int, dias_atrasado int, dias_justificada int, dias_folga int,
  prospeccoes numeric, ligacoes numeric, contatos_efetivos numeric, mensagens numeric,
  leads_qualificados numeric, reunioes_agendadas numeric, reunioes_realizadas numeric,
  propostas numeric, vendas numeric, faturamento numeric,
  metrica_principal text, realizado_principal numeric, meta_principal numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with base as (
    select c.* from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer','inside_sales')
      and (p_equipe is null or c.equipe_id = p_equipe)
      and (p_colaborador is null or c.id = p_colaborador)
  ), calc as (
    select b.id, b.nome_completo, b.funcao, b.equipe_id,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'presente')::int as pres,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'ausente')::int as aus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'atrasado')::int as atr,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'justificada')::int as jus,
      (select count(*) from public.presencas p where p.colaborador_id = b.id and p.data between p_inicio and p_fim and p.status = 'folga')::int as fol,
      public.metrica_realizada(b.id, 'prospeccoes', p_inicio, p_fim) as prosp,
      public.metrica_realizada(b.id, 'ligacoes', p_inicio, p_fim) as lig,
      public.metrica_realizada(b.id, 'contatos_efetivos', p_inicio, p_fim) as cont,
      public.metrica_realizada(b.id, 'mensagens', p_inicio, p_fim) as msg,
      public.metrica_realizada(b.id, 'leads_qualificados', p_inicio, p_fim) as lq,
      public.metrica_realizada(b.id, 'reunioes_agendadas', p_inicio, p_fim) as rag,
      public.metrica_realizada(b.id, 'reunioes_realizadas', p_inicio, p_fim) as rre,
      public.metrica_realizada(b.id, 'propostas', p_inicio, p_fim) as prop,
      public.metrica_realizada(b.id, 'vendas', p_inicio, p_fim) as ven,
      public.metrica_realizada(b.id, 'faturamento', p_inicio, p_fim) as fat,
      public.metrica_principal(b.funcao) as mp
    from base b
  ), comp as (
    select calc.*,
      public.metrica_realizada(id, mp, p_inicio, p_fim) as rp,
      public.meta_para(id, mp, p_inicio, p_fim) as mt
    from calc
  )
  select id, nome_completo, funcao, equipe_id, pres, aus, atr, jus, fol,
         prosp, lig, cont, msg, lq, rag, rre, prop, ven, fat,
         mp, rp, mt,
         case when mt > 0 then round(rp / mt * 100, 1) end,
         case when mt is null or mt = 0 then 'sem_meta'
              when rp / mt >= 1 then 'verde' when rp / mt >= 0.7 then 'amarelo' else 'vermelho' end
  from comp
$$;

-- desempenho_sdr (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_sdr(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, equipe_id uuid,
  prospeccoes numeric, ligacoes numeric, ligacoes_atendidas numeric, mensagens numeric, contatos_efetivos numeric,
  leads_trabalhados numeric, leads_qualificados numeric,
  reunioes_agendadas bigint, reunioes_confirmadas bigint, reunioes_realizadas bigint, no_show bigint, reunioes_perdidas bigint,
  taxa_conexao numeric, taxa_conversao numeric, taxa_comparecimento numeric,
  meta_prospeccoes numeric, meta_agendadas numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with sdr as (
    select c.id, c.nome_completo, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('sdr','sdr_closer','inside_sales') and (p_equipe is null or c.equipe_id = p_equipe)
  ), ativ as (
    select a.colaborador_id,
      sum(a.prospeccoes) prosp, sum(a.ligacoes) lig, sum(a.ligacoes_atendidas) lat, sum(a.mensagens) msg,
      sum(a.contatos_efetivos) cont, sum(a.leads_trabalhados) lt, sum(a.leads_qualificados) lq
    from public.atividades_diarias a where a.data between p_inicio and p_fim group by a.colaborador_id
  ), ag as (
    select r.sdr_id, count(*) n from public.reunioes r
    where r.agendada_em between p_inicio and p_fim and r.reuniao_origem_id is null group by r.sdr_id
  ), na_agenda as (
    select r.sdr_id,
      count(*) filter (where r.status in ('confirmada','realizada')) conf,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.status in ('no_show','cancelada')) perd
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.sdr_id
  ), base as (
    select s.id, s.nome_completo, s.equipe_id,
      coalesce(a.prosp,0) prosp, coalesce(a.lig,0) lig, coalesce(a.lat,0) lat, coalesce(a.msg,0) msg,
      coalesce(a.cont,0) cont, coalesce(a.lt,0) lt, coalesce(a.lq,0) lq,
      coalesce(g.n,0) agend, coalesce(n.conf,0) conf, coalesce(n.real,0) real, coalesce(n.ns,0) ns, coalesce(n.perd,0) perd,
      public.meta_para(s.id, 'prospeccoes', p_inicio, p_fim) mprosp,
      public.meta_para(s.id, 'reunioes_agendadas', p_inicio, p_fim) mag
    from sdr s
    left join ativ a on a.colaborador_id = s.id
    left join ag g on g.sdr_id = s.id
    left join na_agenda n on n.sdr_id = s.id
  )
  select id, nome_completo, equipe_id, prosp, lig, lat, msg, cont, lt, lq, agend, conf, real, ns, perd,
    case when lig > 0 then round(100.0 * lat / lig, 1) end,
    case when cont > 0 then round(100.0 * agend / cont, 1) end,
    case when real + ns > 0 then round(100.0 * real / (real + ns), 1) end,
    mprosp, mag,
    case when mag > 0 then round(100.0 * agend / mag, 1) end,
    case when mag is null or mag = 0 then 'sem_meta' when agend / mag >= 1 then 'verde' when agend / mag >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- desempenho_vendas (antes em 0005_prospeccao_reunioes_vendas.sql)
create or replace function public.desempenho_vendas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  reunioes_recebidas bigint, reunioes_realizadas bigint, no_show bigint, propostas bigint, negociacoes_abertas bigint,
  vendas bigint, vendas_perdidas bigint, faturamento numeric, ticket_medio numeric, taxa_conversao numeric,
  meta_faturamento numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with v as (
    select c.id, c.nome_completo, c.funcao, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao::text in ('closer','vendedor','sdr_closer','inside_sales') and (p_equipe is null or c.equipe_id = p_equipe)
  ), r as (
    select r.closer_id,
      count(*) filter (where r.status not in ('cancelada','remarcada')) receb,
      count(*) filter (where r.status = 'realizada') real,
      count(*) filter (where r.status = 'no_show') ns,
      count(*) filter (where r.proposta_enviada) prop,
      count(*) filter (where r.resultado = 'venda') ven,
      count(*) filter (where r.resultado = 'perdida') perd,
      coalesce(sum(r.valor) filter (where r.resultado = 'venda'), 0) fat
    from public.reunioes r where r.data_hora::date between p_inicio and p_fim group by r.closer_id
  ), neg as (
    select r.closer_id, count(*) n from public.reunioes r
    where r.resultado in ('em_negociacao','proposta_enviada') and r.data_hora::date <= p_fim group by r.closer_id
  ), base as (
    select v.id, v.nome_completo, v.funcao, v.equipe_id,
      coalesce(r.receb,0) receb, coalesce(r.real,0) real, coalesce(r.ns,0) ns, coalesce(r.prop,0) prop,
      coalesce(n.n,0) neg, coalesce(r.ven,0) ven, coalesce(r.perd,0) perd, coalesce(r.fat,0) fat,
      public.meta_para(v.id, 'faturamento', p_inicio, p_fim) mfat
    from v left join r on r.closer_id = v.id left join neg n on n.closer_id = v.id
  )
  select id, nome_completo, funcao, equipe_id, receb, real, ns, prop, neg, ven, perd, fat,
    case when ven > 0 then round(fat / ven, 2) end,
    case when real > 0 then round(100.0 * ven / real, 1) end,
    mfat,
    case when mfat > 0 then round(100.0 * fat / mfat, 1) end,
    case when mfat is null or mfat = 0 then 'sem_meta' when fat / mfat >= 1 then 'verde' when fat / mfat >= 0.7 then 'amarelo' else 'vermelho' end
  from base
$$;

-- atingimento_metas (antes em 0006_metas_alertas.sql)
create or replace function public.atingimento_metas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  metrica text, realizado numeric, meta numeric, atingimento numeric, semaforo text)
language sql stable as $$
  select c.id, c.nome_completo, c.funcao, c.equipe_id, m.metrica, r.v, mt.v,
    round(100.0 * r.v / mt.v, 1),
    case when r.v / mt.v >= 1 then 'verde' when r.v / mt.v >= 0.7 then 'amarelo' else 'vermelho' end
  from public.colaboradores c
  cross join unnest(public.metricas_validas()) as m(metrica)
  cross join lateral (select public.meta_para(c.id, m.metrica, p_inicio, p_fim) as v) mt
  cross join lateral (select public.metrica_realizada(c.id, m.metrica, p_inicio, p_fim) as v) r
  where c.ativo and c.funcao::text in ('sdr','closer','vendedor','sdr_closer','inside_sales')
    and (p_equipe is null or c.equipe_id = p_equipe)
    and mt.v > 0
$$;

-- alertas (antes em 0006_metas_alertas.sql)
create or replace function public.alertas(p_data date default current_date)
returns table (severidade text, tipo text, colaborador_id uuid, referencia_id uuid, mensagem text)
language sql stable as $$
  with col as (select * from public.colaboradores where ativo and funcao <> 'gestor'),
  semana as (select greatest(date_trunc('week', p_data)::date, p_data - 6) ini, p_data fim),
  ontem as (select (case extract(isodow from p_data)::int when 1 then p_data - 3 when 7 then p_data - 2 else p_data - 1 end) d),
  a1 as (
    select 'atencao', 'sem_presenca', c.id, null::uuid, c.nome_completo || ' está sem presença registrada hoje'
    from col c where extract(isodow from p_data) < 6
      and not exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = p_data)
  ), a2 as (
    select case when p.status = 'ausente' then 'critico' else 'atencao' end,
           case when p.status = 'ausente' then 'ausente' else 'atraso' end, c.id, p.id,
           c.nome_completo || case when p.status = 'ausente' then ' faltou hoje sem justificativa' else ' chegou atrasado hoje' || coalesce(' (' || to_char(p.hora_entrada, 'HH24:MI') || ')', '') end
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data = p_data and p.status in ('ausente','atrasado')
  ), a3 as (
    select 'critico', 'atrasos_recorrentes', c.id, null::uuid,
           c.nome_completo || ' tem ' || count(*) || ' atrasos nos últimos 30 dias'
    from public.presencas p join col c on c.id = p.colaborador_id
    where p.data between p_data - 29 and p_data and p.status = 'atrasado'
    group by c.id, c.nome_completo having count(*) >= 3
  ), a4 as (
    select 'atencao', 'treinamento_nao_realizado', null::uuid, t.id,
           'O treinamento "' || t.nome || '" de ' || to_char(t.inicio, 'DD/MM') || ' não foi marcado como realizado'
    from public.treinamentos t where t.status = 'planejado' and t.inicio::date < p_data and t.inicio::date >= p_data - 30
  ), a5 as (
    select 'atencao', 'ausencia_treinamento', tp.colaborador_id, t.id,
           c.nome_completo || ' faltou ao treinamento "' || t.nome || '" (' || to_char(t.inicio, 'DD/MM') || ')'
    from public.treinamento_participantes tp join public.treinamentos t on t.id = tp.treinamento_id
    join col c on c.id = tp.colaborador_id
    where tp.presenca = 'ausente' and tp.obrigatorio and t.inicio::date between p_data - 14 and p_data
  ), d as (
    select x.* from semana s, public.desempenho_colaboradores(s.ini, s.fim) x
  ), a6 as (
    select 'critico', 'sdr_prospeccao_baixa', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || round(d.prospeccoes / m.meta * 100) || '% da meta de prospecção da semana'
    from d cross join lateral (select public.meta_para(d.colaborador_id, 'prospeccoes', s.ini, s.fim) meta from semana s) m
    where d.funcao::text in ('sdr','sdr_closer','inside_sales') and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao::text in ('sdr','sdr_closer','inside_sales') and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao::text in ('closer','vendedor','sdr_closer','inside_sales') and d.semaforo = 'vermelho'
  ), a9 as (
    select 'atencao', 'comparecimento_baixo', c.id, null::uuid,
           c.nome_completo || ' tem ' || round(100.0 * count(*) filter (where r.status = 'realizada') / count(*)) || '% de comparecimento nas reuniões dos últimos 30 dias'
    from public.reunioes r join col c on c.id in (r.sdr_id, r.closer_id)
    where r.data_hora::date between p_data - 29 and p_data and r.status in ('realizada','no_show')
    group by c.id, c.nome_completo
    having count(*) >= 5 and count(*) filter (where r.status = 'realizada')::numeric / count(*) < 0.7
  ), a10 as (
    select 'atencao', 'queda_produtividade', c.id, null::uuid,
           c.nome_completo || ' caiu de ' || ant.v || ' para ' || atual.v || ' prospecções (últimos 7 dias contra os 7 anteriores)'
    from col c
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 6, p_data) v) atual
    cross join lateral (select public.metrica_realizada(c.id, 'prospeccoes', p_data - 13, p_data - 7) v) ant
    where c.funcao::text in ('sdr','sdr_closer','inside_sales') and ant.v >= 50 and atual.v < ant.v * 0.7
  ), a11 as (
    select 'critico', 'plano_vencido', r.colaborador_id, r.id,
           'O ' || case r.tipo when 'pdi' then 'PDI' else 'plano de ação' end || ' "' || r.titulo || '" de ' || c.nome_completo || ' venceu em ' || to_char(r.prazo, 'DD/MM')
    from public.registros_lider r join public.colaboradores c on c.id = r.colaborador_id
    where r.tipo in ('plano_acao','pdi') and r.status in ('aberto','em_andamento') and r.prazo < p_data
  ), a12 as (
    -- SDR trabalhou no último dia útil e não lançou nenhuma prospecção
    select 'atencao', 'sem_prospeccao', c.id, null::uuid,
           c.nome_completo || ' não lançou prospecção em ' || to_char(o.d, 'DD/MM')
    from col c cross join ontem o
    where c.funcao::text in ('sdr','sdr_closer','inside_sales')
      and exists (select 1 from public.presencas p where p.colaborador_id = c.id and p.data = o.d and p.status in ('presente','atrasado'))
      and not exists (select 1 from public.atividades_diarias a where a.colaborador_id = c.id and a.data = o.d)
  ), a13 as (
    -- Faltas nos encontros da rotina (daily, treinamento semanal…)
    select 'atencao', 'faltas_rotina', c.id, null::uuid,
           c.nome_completo || ' faltou a ' || count(*) || ' encontros da rotina nos últimos 14 dias'
    from public.ritual_presencas rp join col c on c.id = rp.colaborador_id
    where rp.status = 'ausente' and rp.data between p_data - 13 and p_data
    group by c.id, c.nome_completo having count(*) >= 2
  ), a14 as (
    -- Reuniões que já passaram e continuam como agendada/confirmada
    select 'atencao', 'reuniao_sem_status', coalesce(r.closer_id, r.sdr_id), r.id,
           'A reunião com ' || r.lead_nome || ' de ' || to_char(r.data_hora, 'DD/MM HH24:MI') || ' ainda está sem status (realizada, no-show ou cancelada)'
    from public.reunioes r
    where r.status in ('agendada','confirmada') and r.data_hora::date < p_data and r.data_hora::date >= p_data - 30
  )
  select * from a1 union all select * from a2 union all select * from a3 union all select * from a4
  union all select * from a5 union all select * from a6 union all select * from a7 union all select * from a8
  union all select * from a9 union all select * from a10 union all select * from a11 union all select * from a12
  union all select * from a13 union all select * from a14
$$;

