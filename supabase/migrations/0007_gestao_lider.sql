-- =====================================================================
-- Etapa 5 — gestão do líder
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

-- Acompanhamento com mudança de status atualiza o registro (ex.: plano de ação concluído)
create or replace function public.tg_historico_status() returns trigger
language plpgsql as $$
begin
  if new.status_novo is not null then
    update public.registros_lider set status = new.status_novo where id = new.registro_id and status <> new.status_novo;
  end if;
  return new;
end $$;

drop trigger if exists registros_hist_status on public.registros_lider_historico;
create trigger registros_hist_status after insert on public.registros_lider_historico
  for each row execute function public.tg_historico_status();

-- O histórico de acompanhamento é permanente: quem escreveu não apaga nem edita
drop policy if exists rlh_excluir on public.registros_lider_historico;
create policy rlh_excluir on public.registros_lider_historico for delete to authenticated using (public.eh_gestor());

-- Resumo dos acompanhamentos (para o painel do líder e relatórios)
create or replace function public.resumo_lideranca(p_data date default current_date)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'abertos', count(*) filter (where status in ('aberto','em_andamento')),
    'vencidos', count(*) filter (where status in ('aberto','em_andamento') and prazo < p_data),
    'vencem_7_dias', count(*) filter (where status in ('aberto','em_andamento') and prazo between p_data and p_data + 7),
    'concluidos_30_dias', count(*) filter (where status = 'concluido' and concluido_em >= p_data - 30),
    'feedbacks_30_dias', count(*) filter (where tipo in ('feedback','reconhecimento','ponto_melhoria') and criado_em >= p_data - 30)
  )
  from public.registros_lider
$$;
grant execute on function public.resumo_lideranca(date) to authenticated;
