import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { ehDataISO, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_METRICA, type Funcao } from "@/lib/rotulos";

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
  const desemp = ((desempR.data ?? []) as Desempenho[]).sort((a, b) => (b.atingimento ?? -1) - (a.atingimento ?? -1));
  const alertas = ((alertasR.data ?? []) as Alerta[]).filter((a) => !colaborador || a.colaborador_id === colaborador);
  const erro = resumoR.error || desempR.error;
  const lider = ehLider(perfil);

  const cards: { titulo: string; valor: string; detalhe?: string; tom?: string }[] = [
    { titulo: "Colaboradores", valor: num(r.colaboradores), detalhe: `${num(r.sem_registro)} sem presença registrada` },
    { titulo: "Presentes", valor: num(r.presentes), detalhe: `${num(r.atrasados)} atrasados`, tom: "verde" },
    { titulo: "Ausentes", valor: num(r.ausentes), detalhe: `${num(r.justificadas)} faltas justificadas · ${num(r.folgas)} folgas`, tom: Number(r.ausentes) > 0 ? "vermelho" : undefined },
    { titulo: "Treinamentos realizados", valor: num(r.treinamentos_realizados), detalhe: `Participação ${pct(r.participacao_treinamentos)}` },
    { titulo: "Prospecções", valor: num(r.prospeccoes), detalhe: `${num(r.ligacoes)} ligações · ${num(r.mensagens)} mensagens` },
    { titulo: "Contatos efetivos", valor: num(r.contatos_efetivos), detalhe: `${num(r.ligacoes_atendidas)} ligações atendidas` },
    { titulo: "Reuniões agendadas", valor: num(r.reunioes_agendadas), detalhe: `${num(r.reunioes_confirmadas)} confirmadas` },
    { titulo: "Reuniões realizadas", valor: num(r.reunioes_realizadas), detalhe: `Comparecimento ${pct(r.taxa_comparecimento)}` },
    { titulo: "No-show e canceladas", valor: `${num(r.no_show)} · ${num(r.reunioes_canceladas)}`, detalhe: `${num(r.reunioes_remarcadas)} remarcadas`, tom: Number(r.no_show) > 0 ? "amarelo" : undefined },
    { titulo: "Propostas enviadas", valor: num(r.propostas), detalhe: `${num(r.negociacoes_abertas)} negociações abertas` },
    { titulo: "Vendas fechadas", valor: num(r.vendas), detalhe: `Conversão ${pct(r.taxa_conversao)} · ${num(r.vendas_perdidas)} perdidas` },
    { titulo: "Faturamento", valor: moeda(r.faturamento), detalhe: `Ticket médio ${r.ticket_medio ? moeda(r.ticket_medio) : "—"}` },
  ];
  const ating = r.atingimento_metas;
  const tomAting = ating == null ? "cinza" : ating >= 100 ? "verde" : ating >= 70 ? "amarelo" : "vermelho";

  return (
    <>
      <Cabecalho titulo={lider ? "Painel do gestor" : "Meu painel"} descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} />

      <form className="cartao mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" method="get">
        <div>
          <label htmlFor="periodo" className="rotulo">Período</label>
          <select id="periodo" name="periodo" defaultValue={periodo} className="campo">
            <option value="dia">Dia</option>
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
          </select>
        </div>
        <div>
          <label htmlFor="data" className="rotulo">Data de referência</label>
          <input id="data" name="data" type="date" defaultValue={data} className="campo" />
        </div>
        {lider && (
          <>
            <div>
              <label htmlFor="equipe" className="rotulo">Equipe</label>
              <select id="equipe" name="equipe" defaultValue={equipe ?? ""} className="campo">
                <option value="">Todas</option>
                {(equipesR.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.nome}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="colaborador" className="rotulo">Colaborador</label>
              <select id="colaborador" name="colaborador" defaultValue={colaborador ?? ""} className="campo">
                <option value="">Todos</option>
                {(colabsR.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.nome_completo}</option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="flex items-end gap-2">
          <button className="botao-primario w-full">Filtrar</button>
          <Link href="/" className="botao-secundario">Hoje</Link>
        </div>
      </form>

      {sp.senha === "alterada" && <div className="mb-6"><Aviso tipo="sucesso">Senha alterada. Use a senha nova nas próximas vezes que entrar.</Aviso></div>}
      {erro && <div className="mb-6"><Aviso tipo="erro">Não foi possível calcular os indicadores. Verifique se o banco foi configurado (arquivo supabase/migrations).</Aviso></div>}

      <section className="mb-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="cartao flex flex-col justify-between gap-4 p-5">
          <div>
            <p className="rotulo">Atingimento das metas</p>
            <p className="text-4xl font-bold">{pct(ating)}</p>
            <p className="mt-1 text-sm text-slate-500">Média das pessoas com meta na métrica principal da função</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="selo-verde">{num(r.semaforo?.verde)} na meta</span>
            <span className="selo-amarelo">{num(r.semaforo?.amarelo)} em atenção</span>
            <span className="selo-vermelho">{num(r.semaforo?.vermelho)} abaixo</span>
            <span className="selo-cinza">{num(r.semaforo?.sem_meta)} sem meta</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${tomAting === "verde" ? "bg-emerald-500" : tomAting === "amarelo" ? "bg-amber-500" : tomAting === "vermelho" ? "bg-red-500" : "bg-slate-300"}`}
              style={{ width: `${Math.min(100, Number(ating) || 0)}%` }}
            />
          </div>
        </div>
        <div className="cartao p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Precisa de atenção hoje</h2>
            <span className="flex items-center gap-3">
              <span className="selo-cinza">{alertas.length}</span>
              <Link href={`/alertas?data=${data}`} className="text-xs font-bold text-marca-700 hover:underline">Ver todos ›</Link>
            </span>
          </div>
          {alertas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum alerta para {new Date(data + "T12:00").toLocaleDateString("pt-BR")}.</p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {alertas.map((a, i) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <span className={a.severidade === "critico" ? "selo-vermelho" : "selo-amarelo"}>{a.severidade === "critico" ? "Crítico" : "Atenção"}</span>
                  <span className="min-w-0">{a.mensagem}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.titulo} className="cartao p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.titulo}</p>
            <p className={`mt-1 text-2xl font-bold ${c.tom === "vermelho" ? "text-red-700" : c.tom === "amarelo" ? "text-amber-700" : c.tom === "verde" ? "text-emerald-700" : "text-slate-900"}`}>{c.valor}</p>
            {c.detalhe && <p className="mt-1 text-xs text-slate-500">{c.detalhe}</p>}
          </div>
        ))}
      </section>

      <section className="cartao overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-bold">Ranking de desempenho</h2>
          <span className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            Verde ≥ 100% · Amarelo 70–99% · Vermelho &lt; 70%
            <Link href={`/performance?periodo=${periodo}&data=${data}`} className="font-bold text-marca-700 hover:underline">Todas as metas ›</Link>
          </span>
        </div>
        {desemp.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Nenhum SDR, closer ou vendedor ativo no filtro escolhido.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th><th>Colaborador</th><th>Função</th><th className="text-right">Presença</th>
                  <th className="text-right">Prospecções</th><th className="text-right">Agendadas</th><th className="text-right">Realizadas</th>
                  <th className="text-right">Vendas</th><th className="text-right">Faturamento</th><th>Meta principal</th><th className="text-right">Atingimento</th>
                </tr>
              </thead>
              <tbody>
                {desemp.map((d, i) => (
                  <tr key={d.colaborador_id}>
                    <td className="text-slate-400">{i + 1}</td>
                    <td><Link href={`/equipe/${d.colaborador_id}`} className="font-semibold text-marca-700 hover:underline">{d.nome}</Link></td>
                    <td>{ROTULO_FUNCAO[d.funcao]}</td>
                    <td className="text-right">{d.dias_presente + d.dias_atrasado} dias{d.dias_ausente ? <span className="ml-1 text-red-600">· {d.dias_ausente} faltas</span> : null}</td>
                    <td className="text-right">{num(d.prospeccoes)}</td>
                    <td className="text-right">{num(d.reunioes_agendadas)}</td>
                    <td className="text-right">{num(d.reunioes_realizadas)}</td>
                    <td className="text-right">{num(d.vendas)}</td>
                    <td className="text-right">{moeda(d.faturamento)}</td>
                    <td className="text-slate-500">
                      {d.metrica_principal ? ROTULO_METRICA[d.metrica_principal] : "—"}
                      {d.meta_principal ? ` · ${d.metrica_principal === "faturamento" ? moeda(d.realizado_principal) + " de " + moeda(d.meta_principal) : num(d.realizado_principal) + " de " + num(d.meta_principal)}` : ""}
                    </td>
                    <td className="text-right">
                      <span className={d.semaforo === "verde" ? "selo-verde" : d.semaforo === "amarelo" ? "selo-amarelo" : d.semaforo === "vermelho" ? "selo-vermelho" : "selo-cinza"}>
                        {d.atingimento == null ? "Sem meta" : pct(d.atingimento)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
