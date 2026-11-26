-- =====================================================================
-- Etapa 2 — presença e treinamentos
-- Pode ser rodado mais de uma vez sem erro: só cria o que ainda não existe.
-- =====================================================================

-- Fuso do Brasil: datas de reuniões e treinamentos à noite não "pulam" para o dia seguinte
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/Sao_Paulo');
exception when others then
  raise notice 'Fuso não alterado: %', sqlerrm;
end $$;

-- Configurações gerais (uma linha só)
create table if not exists public.configuracoes (
  id int primary key default 1 check (id = 1),
  hora_entrada time not null default '08:00',
  tolerancia_minutos int not null default 10 check (tolerancia_minutos between 0 and 120),
  atualizado_em timestamptz not null default now()
);
insert into public.configuracoes (id) values (1) on conflict (id) do nothing;

alter table public.configuracoes enable row level security;
drop policy if exists config_ler on public.configuracoes;
drop policy if exists config_gestor on public.configuracoes;
create policy config_ler on public.configuracoes for select to authenticated using (public.meu_nivel() is not null);
create policy config_gestor on public.configuracoes for update to authenticated using (public.eh_gestor()) with check (public.eh_gestor());
grant select, update on public.configuracoes to authenticated;

drop trigger if exists configuracoes_atualizado on public.configuracoes;
create trigger configuracoes_atualizado before update on public.configuracoes
  for each row execute function public.tg_atualizado_em();
drop trigger if exists configuracoes_auditoria on public.configuracoes;
create trigger configuracoes_auditoria after insert or update or delete on public.configuracoes
  for each row execute function public.tg_auditoria();

-- Atraso automático: "presente" com entrada depois do horário + tolerância vira "atrasado"
create or replace function public.tg_atraso_automatico() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limite time;
begin
  if new.status = 'presente' and new.hora_entrada is not null then
    select (hora_entrada + make_interval(mins => tolerancia_minutos))::time into v_limite
      from public.configuracoes where id = 1;
    if v_limite is not null and new.hora_entrada > v_limite then
      new.status := 'atrasado';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists presencas_atraso on public.presencas;
create trigger presencas_atraso before insert or update on public.presencas
  for each row execute function public.tg_atraso_automatico();

-- Treinamento: nota e aproveitamento só para quem participou
alter table public.treinamento_participantes drop constraint if exists tp_avaliacao_so_presente;
alter table public.treinamento_participantes
  add constraint tp_avaliacao_so_presente
  check (presenca = 'presente' or (nota is null and aproveitamento is null));
