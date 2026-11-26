-- =====================================================================
-- Etapa 3 — prospecção (SDR), reuniões e vendas
-- Só funções (create or replace): pode ser rodado mais de uma vez sem erro.
-- Todas rodam com as permissões de quem chama: cada um só soma o que pode ver.
-- =====================================================================

-- Reunião remarcada não conta como novo agendamento do SDR (a original já contou)
create or replace function public.metrica_realizada(p_colaborador uuid, p_metrica text, p_inicio date, p_fim date)
returns numeric language sql stable as $$
  select case
    when p_metrica in ('prospeccoes','ligacoes','ligacoes_atendidas','mensagens','contatos_efetivos','leads_trabalhados','leads_qualificados') then
      (select coalesce(sum(case p_metrica
          when 'prospeccoes' then a.prospeccoes when 'ligacoes' then a.ligacoes
          when 'ligacoes_atendidas' then a.ligacoes_atendidas when 'mensagens' then a.mensagens
          when 'contatos_efetivos' then a.contatos_efetivos when 'leads_trabalhados' then a.leads_trabalhados
          when 'leads_qualificados' then a.leads_qualificados end), 0)
       from public.atividades_diarias a
       where a.colaborador_id = p_colaborador and a.data between p_inicio and p_fim)
    when p_metrica = 'reunioes_agendadas' then
      (select count(*) from public.reunioes r where r.sdr_id = p_colaborador and r.reuniao_origem_id is null
         and r.agendada_em between p_inicio and p_fim)
    when p_metrica = 'reunioes_confirmadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status in ('confirmada','realizada') and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'reunioes_realizadas' then
      (select count(*) from public.reunioes r where (r.sdr_id = p_colaborador or r.closer_id = p_colaborador)
         and r.status = 'realizada' and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'propostas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.proposta_enviada
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'vendas' then
      (select count(*) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
    when p_metrica = 'faturamento' then
      (select coalesce(sum(r.valor), 0) from public.reunioes r where r.closer_id = p_colaborador and r.resultado = 'venda'
         and r.data_hora::date between p_inicio and p_fim)
  end
$$;

-- Painel dos SDRs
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
    where c.ativo and c.funcao = 'sdr' and (p_equipe is null or c.equipe_id = p_equipe)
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

-- Painel de closers e vendedores
create or replace function public.desempenho_vendas(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (
  colaborador_id uuid, nome text, funcao public.funcao, equipe_id uuid,
  reunioes_recebidas bigint, reunioes_realizadas bigint, no_show bigint, propostas bigint, negociacoes_abertas bigint,
  vendas bigint, vendas_perdidas bigint, faturamento numeric, ticket_medio numeric, taxa_conversao numeric,
  meta_faturamento numeric, atingimento numeric, semaforo text)
language sql stable as $$
  with v as (
    select c.id, c.nome_completo, c.funcao, c.equipe_id from public.colaboradores c
    where c.ativo and c.funcao in ('closer','vendedor') and (p_equipe is null or c.equipe_id = p_equipe)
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

-- Motivos de perda no período
create or replace function public.motivos_perda_resumo(p_inicio date, p_fim date, p_equipe uuid default null)
returns table (motivo text, quantidade bigint)
language sql stable as $$
  select coalesce(m.nome, 'Sem motivo'), count(*)
  from public.reunioes r
  left join public.motivos_perda m on m.id = r.motivo_perda_id
  left join public.colaboradores c on c.id = r.closer_id
  where r.resultado = 'perdida' and r.data_hora::date between p_inicio and p_fim
    and (p_equipe is null or c.equipe_id = p_equipe)
  group by 1 order by 2 desc
$$;

-- Resumo geral: mesma regra de agendamento (remarcação não conta de novo)
create or replace function public.resumo_operacao(
  p_inicio date, p_fim date, p_equipe uuid default null, p_colaborador uuid default null)
returns jsonb language sql stable as $$
  with col as (
    select c.id from public.colaboradores c
    where c.ativo and (p_equipe is null or c.equipe_id = p_equipe) and (p_colaborador is null or c.id = p_colaborador)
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

-- Diretório do time: só nome e função de quem está ativo, para qualquer usuário logado.
-- Permite ao SDR escolher o vendedor da reunião e ver o nome dele na agenda,
-- sem liberar o resto do cadastro (e-mail, telefone, presença, indicadores).
create or replace function public.diretorio_time()
returns table (id uuid, nome text, funcao public.funcao)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome_completo, c.funcao from public.colaboradores c
  where c.ativo and public.meu_nivel() is not null
  order by c.nome_completo
$$;
grant execute on function public.diretorio_time() to authenticated;
revoke execute on function public.diretorio_time() from anon;

grant execute on function public.desempenho_sdr(date, date, uuid) to authenticated;
grant execute on function public.desempenho_vendas(date, date, uuid) to authenticated;
grant execute on function public.motivos_perda_resumo(date, date, uuid) to authenticated;
