-- =====================================================================
-- Rotina do time: encontros fixos da semana (daily, treinamento…) e a chamada de cada encontro
-- Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.rituais (
  id uuid primary key default gen_random_uuid(),
  dia_semana smallint not null check (dia_semana between 1 and 7),   -- 1 = segunda … 7 = domingo
  hora time not null,
  titulo text not null check (length(trim(titulo)) between 2 and 40), -- ex.: Daily, Treinamento, Sala Dubai
  local text check (local is null or length(local) <= 60),            -- ex.: Sala New York
  local_detalhe text check (local_detalhe is null or length(local_detalhe) <= 60), -- ex.: Sala do café
  destaque boolean not null default false,                             -- card em verde-limão
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists rituais_dia_idx on public.rituais (dia_semana, hora);

create table if not exists public.ritual_presencas (
  ritual_id uuid not null references public.rituais(id) on delete cascade,
  data date not null,
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  status text not null check (status in ('presente','atrasado','ausente','justificado')),
  observacao text check (observacao is null or length(observacao) <= 300),
  registrado_por uuid references public.colaboradores(id) on delete set null,
  registrado_em timestamptz not null default now(),
  primary key (ritual_id, data, colaborador_id)
);
create index if not exists ritual_presencas_data_idx on public.ritual_presencas (data);
create index if not exists ritual_presencas_colab_idx on public.ritual_presencas (colaborador_id);

-- A data da chamada precisa cair no dia da semana do encontro
create or replace function public.tg_ritual_dia_certo() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dia smallint;
begin
  select dia_semana into v_dia from public.rituais where id = new.ritual_id;
  if v_dia is not null and extract(isodow from new.data)::smallint <> v_dia then
    raise exception 'DIA_ERRADO: esta data não é o dia da semana deste encontro.';
  end if;
  new.registrado_por := coalesce(public.meu_colaborador_id(), new.registrado_por);
  new.registrado_em := now();
  return new;
end $$;

drop trigger if exists ritual_presencas_valida on public.ritual_presencas;
create trigger ritual_presencas_valida before insert or update on public.ritual_presencas
  for each row execute function public.tg_ritual_dia_certo();

drop trigger if exists rituais_atualizado on public.rituais;
create trigger rituais_atualizado before update on public.rituais
  for each row execute function public.tg_atualizado_em();
drop trigger if exists rituais_auditoria on public.rituais;
create trigger rituais_auditoria after insert or update or delete on public.rituais
  for each row execute function public.tg_auditoria();
drop trigger if exists ritual_presencas_auditoria on public.ritual_presencas;
create trigger ritual_presencas_auditoria after insert or update or delete on public.ritual_presencas
  for each row execute function public.tg_auditoria();

-- Permissões: todos veem a rotina; só o gestor muda; chamada segue as regras da presença
alter table public.rituais enable row level security;
alter table public.ritual_presencas enable row level security;

drop policy if exists rituais_ler on public.rituais;
drop policy if exists rituais_gestor on public.rituais;
create policy rituais_ler on public.rituais for select to authenticated using (public.meu_nivel() is not null);
create policy rituais_gestor on public.rituais for all to authenticated using (public.eh_gestor()) with check (public.eh_gestor());

drop policy if exists rp_ler on public.ritual_presencas;
drop policy if exists rp_inserir on public.ritual_presencas;
drop policy if exists rp_editar on public.ritual_presencas;
drop policy if exists rp_excluir on public.ritual_presencas;
create policy rp_ler on public.ritual_presencas for select to authenticated using (public.pode_ver(colaborador_id));
create policy rp_inserir on public.ritual_presencas for insert to authenticated with check (public.pode_gerir(colaborador_id));
create policy rp_editar on public.ritual_presencas for update to authenticated using (public.pode_gerir(colaborador_id)) with check (public.pode_gerir(colaborador_id));
create policy rp_excluir on public.ritual_presencas for delete to authenticated using (public.pode_gerir(colaborador_id));

grant select, insert, update, delete on public.rituais, public.ritual_presencas to authenticated;

-- Rotina inicial do Grupo Silva (só se ainda não houver nenhuma)
insert into public.rituais (dia_semana, hora, titulo, local, local_detalhe, destaque)
select * from (values
  (1::smallint, '09:30'::time, 'Daily', null::text, null::text, false),
  (2::smallint, '09:00'::time, 'Treinamento', 'Sala New York', 'Sala do café', true),
  (3::smallint, '09:30'::time, 'Daily', null, null, false),
  (4::smallint, '10:00'::time, 'Sala Dubai', 'Sala de treinamento', null, true),
  (5::smallint, '09:30'::time, 'Daily', null, null, false)
) as v(dia_semana, hora, titulo, local, local_detalhe, destaque)
where not exists (select 1 from public.rituais);
