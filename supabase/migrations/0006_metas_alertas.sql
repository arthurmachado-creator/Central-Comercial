-- =====================================================================
-- Etapa 4 — metas, performance e alertas
-- Só funções (create or replace): pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- Atingimento de cada meta de cada pessoa no período (só métricas que têm meta)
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
  where c.ativo and c.funcao in ('sdr','closer','vendedor')
    and (p_equipe is null or c.equipe_id = p_equipe)
    and mt.v > 0
$$;
grant execute on function public.atingimento_metas(date, date, uuid) to authenticated;

-- Alertas automáticos (versão ampliada)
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
    where d.funcao = 'sdr' and m.meta > 0 and d.prospeccoes / m.meta < 0.7
  ), a7 as (
    select 'atencao', 'poucas_reunioes', d.colaborador_id, null::uuid,
           d.nome || ' agendou ' || d.reunioes_agendadas || ' reuniões na semana (' || d.atingimento || '% da meta)'
    from d where d.funcao = 'sdr' and d.semaforo = 'vermelho'
  ), a8 as (
    select 'critico', 'vendedor_abaixo_meta', d.colaborador_id, null::uuid,
           d.nome || ' está em ' || d.atingimento || '% da meta de faturamento da semana'
    from d where d.funcao in ('closer','vendedor') and d.semaforo = 'vermelho'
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
    where c.funcao = 'sdr' and ant.v >= 50 and atual.v < ant.v * 0.7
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
    where c.funcao = 'sdr'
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
grant execute on function public.alertas(date) to authenticated;
