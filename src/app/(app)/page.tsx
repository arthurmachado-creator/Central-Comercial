import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { DataAuto } from "@/components/data-auto";
import { ehDataISO, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, type Funcao } from "@/lib/rotulos";

export const metadata = { title: "Painel do gestor" };

type Resumo = Record<string, number | null> & { semaforo?: { verde: number; amarelo: number; vermelho: number; sem_meta: number } };
type Desempenho = {
  colaborador_id: string; nome: string; funcao: Funcao; prospeccoes: number; reunioes_agendadas: number;
  reunioes_realizadas: number; vendas: number; faturamento: number; metrica_principal: string | null;
  realizado_principal: number | null; meta_principal: number | null; atingimento: number | null; semaforo: string;
  dias_presente: number; dias_atrasado: number; dias_ausente: number;
};
type Alerta = { severidade: string; tipo: string; colaborador_id: string | null; mensagem: string };

const uuidOk = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const corSelo = (s: string) => (s === "verde" ? "selo-verde" : s === "amarelo" ? "selo-amarelo" : s === "vermelho" ? "selo-vermelho" : "selo-cinza");

export default async function PainelPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "semana" || sp.periodo === "mes" ? sp.periodo : "dia";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = uuidOk(sp.equipe) ? sp.equipe : null;
  const colaborador = uuidOk(sp.colaborador) ? sp.colaborador : null;
  const { inicio, fim, rotulo } = intervalo(periodo, data);

  const [resumoR, desempR, alertasR, equipesR, colabsR] = await Promise.all([
    supabase.rpc("resumo_operacao", { p_inicio: inicio, p_fim: fim, p_equipe: equipe, p_colaborador: colaborador }),
    supabase.rpc("desempenho_colaboradores", { p_inicio: inicio, p_fim: fim, p_equipe: equipe, p_colaborador: colaborador }),
    supabase.rpc("alertas", { p_data: data }),
    supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).order("nome_completo"),
  ]);

  const r = (resumoR.data ?? {}) as Resumo;
  const desemp = ((desempR.data ?? []) as Desempenho[]).sort((a, b) => (b.atingimento ?? -1) - (a.atingimento ?? -1) || Number(b.faturamento) - Number(a.faturamento));
  const alertas = ((alertasR.data ?? []) as Alerta[]).filter((a) => !colaborador || a.colaborador_id === colaborador);
  const erro = resumoR.error || desempR.error;
  const lider = ehLider(perfil);
  const equipes = equipesR.data ?? [];

  const ating = r.atingimento_metas;
  const tomAting = ating == null ? "cinza" : ating >= 100 ? "verde" : ating >= 70 ? "amarelo" : "vermelho";
  const presentes = Number(r.presentes ?? 0) + Number(r.atrasados ?? 0);
  const ausentes = Number(r.ausentes ?? 0);
  const registrados = presentes + ausentes + Number(r.justificadas ?? 0) + Number(r.folgas ?? 0);
  const semRegistro = Number(r.sem_registro ?? 0);
  // Presença: sem nada lançado não é "ninguém veio"; na semana/mês vira assiduidade (dias presentes ÷ dias lançados)
  const presencaCard =
    registrados === 0
      ? { titulo: "Presença", valor: "—", detalhe: periodo === "dia" ? "Ainda não lançada hoje" : "Nada lançado no período", destaque: false, alerta: false }
      : periodo === "dia"
        ? {
            titulo: "Presença",
            valor: `${num(presentes)}/${num(r.colaboradores)}`,
            detalhe: [ausentes ? `${num(ausentes)} ${ausentes === 1 ? "falta" : "faltas"}` : "", Number(r.atrasados) ? `${num(r.atrasados)} atrasos` : "", semRegistro ? `${num(semRegistro)} sem registro` : ""].filter(Boolean).join(" · ") || "Todos presentes",
            destaque: false,
            alerta: ausentes > 0,
          }
        : {
            titulo: "Assiduidade",
            valor: pct(presentes + ausentes ? Math.round((presentes / (presentes + ausentes)) * 1000) / 10 : null),
            detalhe: `${num(ausentes)} ${ausentes === 1 ? "falta" : "faltas"} · ${num(r.atrasados)} atrasos${semRegistro ? ` · ${num(semRegistro)} dias sem registro` : ""}`,
            destaque: false,
            alerta: ausentes > 0,
          };

  // Os 4 números que importam; o resto fica em "Ver mais números"
  const principais = [
    { titulo: "Faturamento", valor: moeda(r.faturamento), detalhe: `${num(r.vendas)} ${Number(r.vendas) === 1 ? "venda" : "vendas"} · ticket ${r.ticket_medio ? moeda(r.ticket_medio) : "—"}`, destaque: true, alerta: false },
    { titulo: "Reuniões feitas", valor: num(r.reunioes_realizadas), detalhe: `${num(r.no_show)} no-show · comparecimento ${pct(r.taxa_comparecimento)}`, destaque: false, alerta: false },
    { titulo: "Prospecções", valor: num(r.prospeccoes), detalhe: `${num(r.reunioes_agendadas)} reuniões agendadas`, destaque: false, alerta: false },
    presencaCard,
  ];
  const mais: [string, string, string][] = [
    ["Contatos efetivos", num(r.contatos_efetivos), `${num(r.ligacoes)} ligações · ${num(r.ligacoes_atendidas)} atendidas`],
    ["Reuniões confirmadas", num(r.reunioes_confirmadas), `${num(r.reunioes_canceladas)} canceladas · ${num(r.reunioes_remarcadas)} remarcadas`],
    ["Propostas enviadas", num(r.propostas), `${num(r.negociacoes_abertas)} negociações abertas`],
    ["Conversão", pct(r.taxa_conversao), `${num(r.vendas_perdidas)} vendas perdidas`],
    ["Treinamentos", num(r.treinamentos_realizados), `participação ${pct(r.participacao_treinamentos)}`],
    ["Sem presença registrada", num(r.sem_registro), `${num(r.justificadas)} justificadas · ${num(r.folgas)} folgas`],
  ];
  const top = desemp.slice(0, 8);
  const periodos: [Periodo, string][] = [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]];
  const qs = (p: Periodo) => `/?periodo=${p}&data=${data}${equipe ? `&equipe=${equipe}` : ""}${colaborador ? `&colaborador=${colaborador}` : ""}`;

  return (
    <>
      <Cabecalho titulo={lider ? "Painel do gestor" : "Meu painel"} descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} />

      {/* Filtro compacto: período em botões, data e (para o líder) colaborador */}
      <form className="mb-6 flex flex-wrap items-center gap-3" method="get">
        <div className="inline-flex overflow-hidden rounded-xl border border-slate-300" role="group" aria-label="Período">
          {periodos.map(([p, rot]) => (
            <Link
              key={p}
              href={qs(p)}
              aria-current={periodo === p ? "page" : undefined}
              className={`px-4 py-2 text-sm font-bold ${periodo === p ? "bg-marca-600 text-tinta" : "text-slate-600 hover:text-slate-900"}`}
            >
              {rot}
            </Link>
          ))}
        </div>
        <input type="hidden" name="periodo" value={periodo} />
        <DataAuto valor={data} className="campo w-auto" rotuloOculto="Data de referência" />
        {lider && equipes.length > 1 && (
          <>
            <label htmlFor="equipe" className="sr-only">Equipe</label>
            <select id="equipe" name="equipe" defaultValue={equipe ?? ""} className="campo w-auto">
              <option value="">Todas as equipes</option>
              {equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          </>
        )}
        {lider && (
          <>
            <label htmlFor="colaborador" className="sr-only">Colaborador</label>
            <select id="colaborador" name="colaborador" defaultValue={colaborador ?? ""} className="campo w-auto min-w-[200px]">
              <option value="">Time todo</option>
              {(colabsR.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome_completo}</option>)}
            </select>
          </>
        )}
        <button className="botao-secundario">Aplicar</button>
        {(periodo !== "dia" || data !== hojeISO() || colaborador || equipe) && <Link href="/" className="text-sm font-semibold text-slate-500 hover:text-slate-900">Voltar para hoje</Link>}
      </form>

      {sp.senha === "alterada" && <div className="mb-6"><Aviso tipo="sucesso">Senha alterada. Use a senha nova nas próximas vezes que entrar.</Aviso></div>}
      {erro && <div className="mb-6"><Aviso tipo="erro">Não foi possível calcular os indicadores. Verifique se o banco foi configurado (arquivo supabase/migrations).</Aviso></div>}

      {/* Os 4 números principais */}
      <section className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {principais.map((c) => (
          <div key={c.titulo} className={c.destaque ? "rounded-xl bg-marca-600 p-5 text-tinta" : "cartao p-5"}>
            <p className={`text-xs font-bold uppercase tracking-wide ${c.destaque ? "" : "text-slate-500"}`}>{c.titulo}</p>
            <p className={`mt-1 font-display text-4xl leading-none ${c.destaque ? "" : c.alerta ? "text-red-500" : "text-slate-900"}`}>{c.valor}</p>
            <p className={`mt-2 text-xs ${c.destaque ? "font-semibold opacity-80" : "text-slate-500"}`}>{c.detalhe}</p>
          </div>
        ))}
      </section>

      {/* Metas e o que precisa de atenção */}
      <section className="mb-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="cartao flex flex-col gap-3 p-5">
          <p className="rotulo">Metas do time</p>
          <p className="font-display text-4xl leading-none">{pct(ating)}</p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${tomAting === "verde" ? "bg-emerald-500" : tomAting === "amarelo" ? "bg-amber-500" : tomAting === "vermelho" ? "bg-red-500" : "bg-slate-300"}`}
              style={{ width: `${Math.min(100, Number(ating) || 0)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            {num(r.semaforo?.verde)} na meta · {num(r.semaforo?.amarelo)} em atenção · {num(r.semaforo?.vermelho)} abaixo
          </p>
        </div>
        <div className="cartao p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="rotulo">Precisa de atenção</p>
            {alertas.length > 0 && <Link href={`/alertas?data=${data}`} className="text-xs font-bold text-marca-600 hover:underline">Ver {alertas.length === 1 ? "o alerta" : `os ${alertas.length}`} ›</Link>}
          </div>
          {alertas.length === 0 ? (
            <p className="text-sm text-slate-500">Tudo em dia. Nenhum alerta.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.slice(0, 3).map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.severidade === "critico" ? "bg-red-500" : "bg-amber-400"}`} aria-label={a.severidade === "critico" ? "Crítico" : "Atenção"} />
                  <span className="min-w-0">{a.mensagem}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Ranking enxuto */}
      <section className="cartao mb-6 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-display text-xl uppercase tracking-wide">Ranking</h2>
          <Link href={`/performance?periodo=${periodo}&data=${data}`} className="text-xs font-bold text-marca-600 hover:underline">Ver metas de todos ›</Link>
        </div>
        {top.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Ninguém do time comercial no filtro escolhido.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th><th>Colaborador</th><th className="text-right">Reuniões feitas</th><th className="text-right">Vendas</th>
                  <th className="text-right">Faturamento</th><th className="text-right">Meta</th>
                </tr>
              </thead>
              <tbody>
                {top.map((d, i) => (
                  <tr key={d.colaborador_id}>
                    <td className="text-slate-400">{i + 1}</td>
                    <td>
                      <Link href={`/equipe/${d.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{d.nome}</Link>
                      <span className="block text-[11px] text-slate-500">{ROTULO_FUNCAO[d.funcao] ?? d.funcao}</span>
                    </td>
                    <td className="text-right">{num(d.reunioes_realizadas)}</td>
                    <td className="text-right">{num(d.vendas)}</td>
                    <td className="text-right font-semibold">{moeda(d.faturamento)}</td>
                    <td className="text-right"><span className={corSelo(d.semaforo)}>{d.atingimento == null ? "Sem meta" : pct(d.atingimento)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {desemp.length > top.length && <p className="px-5 py-3 text-xs text-slate-500">Mostrando os {top.length} primeiros de {desemp.length}.</p>}
          </div>
        )}
      </section>

      {/* O resto dos números, fechado por padrão */}
      <details className="cartao group p-5">
        <summary className="cursor-pointer list-none text-sm font-bold text-slate-600 hover:text-slate-900">
          <span className="group-open:hidden">+ Ver mais números</span>
          <span className="hidden group-open:inline">− Esconder números</span>
        </summary>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {mais.map(([tit, val, det]) => (
            <div key={tit} className="rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{tit}</p>
              <p className="font-display text-2xl text-slate-900">{val}</p>
              <p className="text-[11px] text-slate-500">{det}</p>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}
