-- =====================================================================
-- Sugestão da semana: na sexta, um resumo (feito pela IA) das dailys de
-- segunda a quinta, com onde o time teve mais dificuldade e o que fazer.
-- Fica guardado por equipe e semana. Pode ser rodado mais de uma vez sem erro.
-- =====================================================================

create table if not exists public.sugestoes_semana (
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),   -- segunda-feira da semana
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'object'),
  modelo text,
  gerado_por uuid references public.colaboradores(id) on delete set null,
  gerado_em timestamptz not null default now(),
  primary key (equipe_id, semana)
);

alter table public.sugestoes_semana enable row level security;

drop policy if exists ss_ler on public.sugestoes_semana;
drop policy if exists ss_gerir on public.sugestoes_semana;
create policy ss_ler on public.sugestoes_semana for select to authenticated using (public.pode_ver_equipe(equipe_id));
create policy ss_gerir on public.sugestoes_semana for all to authenticated
  using (public.pode_gerir_equipe(equipe_id)) with check (public.pode_gerir_equipe(equipe_id));

grant select, insert, update, delete on public.sugestoes_semana to authenticated;
revoke all on public.sugestoes_semana from anon;

-- Quem gerou é sempre quem está logado
create or replace function public.tg_sugestao_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.gerado_por := public.meu_colaborador_id();
  new.gerado_em := now();
  return new;
end $$;

drop trigger if exists sugestao_autor on public.sugestoes_semana;
create trigger sugestao_autor before insert or update on public.sugestoes_semana
  for each row execute function public.tg_sugestao_autor();
