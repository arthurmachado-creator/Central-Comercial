import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { moeda, num, pct, FUSO } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_METRICA } from "@/lib/rotulos";
import { assiduidade, lerFiltro, montarRelatorio, queryRelatorio, ROT_PERIODO } from "@/lib/relatorio";

export const metadata = { title: "Relatórios" };

function Secao({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="cartao overflow-hidden">
      <h2 className="flex items-baseline gap-3 border-b border-slate-200 px-4 py-3 font-display text-xl uppercase tracking-wide">
        <span className="text-marca-600">{String(n).padStart(2, "0")}</span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

const Vazio = ({ texto }: { texto: string }) => <p className="p-4 text-sm text-slate-500">{texto}</p>;

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const filtro = lerFiltro(await searchParams);
  const lider = ehLider(perfil);
  const [rel, { data: equipes }] = await Promise.all([
    montarRelatorio(supabase, filtro),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
  ]);
  const r = rel.resumo;
  const qs = queryRelatorio(filtro);
  const fmt = (m: string, v: number) => (m === "faturamento" ? moeda(v) : num(Math.round(v * 10) / 10));

  const kpis: [string, string, string?][] = [
    ["Colaboradores", num(r.colaboradores)],
    ["Presenças", num(Number(r.presentes ?? 0) + Number(r.atrasados ?? 0)), `${num(r.atrasados)} com atraso`],
    ["Faltas", num(r.ausentes), `${num(r.justificadas)} justificadas · ${num(r.sem_registro)} sem registro`],
    ["Treinamentos", num(r.treinamentos_realizados), `Participação ${pct(r.participacao_treinamentos)}`],
    ["Prospecções", num(r.prospeccoes), `${num(r.ligacoes)} ligações · ${num(r.contatos_efetivos)} contatos`],
    ["Reuniões agendadas", num(r.reunioes_agendadas), `${num(r.reunioes_confirmadas)} confirmadas`],
    ["Reuniões realizadas", num(r.reunioes_realizadas), `Comparecimento ${pct(r.taxa_comparecimento)} · ${num(r.no_show)} no-show`],
    ["Propostas", num(r.propostas), `${num(r.negociacoes_abertas)} negociações abertas`],
    ["Vendas", num(r.vendas), `Conversão ${pct(r.taxa_conversao)} · ${num(r.vendas_perdidas)} perdidas`],
    ["Faturamento", moeda(r.faturamento), `Ticket médio ${r.ticket_medio ? moeda(r.ticket_medio) : "—"}`],
    ["Atingimento das metas", pct(r.atingimento_metas), "Média da métrica principal de cada função"],
  ];

  return (
    <>
      <Cabecalho
        titulo={ROT_PERIODO[filtro.periodo]}
        descricao={`${rel.rotulo}${rel.equipeNome ? " · Equipe " + rel.equipeNome : ""} · gerado em ${new Date(rel.geradoEm).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" })}`}
        acoes={
          <>
            <a href={`/relatorios/excel?${qs}`} className="botao-secundario">Baixar Excel</a>
            <a href={`/relatorios/pdf?${qs}`} className="botao-primario">Baixar PDF</a>
          </>
        }
      />
      <FiltroPeriodo caminho="/relatorios" periodo={filtro.periodo} data={filtro.data} equipe={filtro.equipe ?? ""} equipes={lider ? equipes ?? [] : undefined} />

      <div className="flex flex-col gap-6">
        <Secao n={1} titulo="Resultado geral da operação">
          <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 lg:grid-cols-4">
            {kpis.map(([t, v, s]) => (
              <div key={t} className="bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
                <p className="font-display text-2xl text-slate-900">{v}</p>
                {s && <p className="text-[11px] text-slate-500">{s}</p>}
              </div>
            ))}
          </div>
        </Secao>

        <Secao n={2} titulo="Pontos de atenção">
          {rel.alertas.length === 0 ? <Vazio texto="Nenhum alerta no fechamento do período." /> : (
            <ul className="divide-y divide-slate-200">
              {rel.alertas.slice(0, 20).map((a, i) => (
                <li key={i} className="flex gap-3 px-4 py-2.5 text-sm">
                  <span className={a.severidade === "critico" ? "selo-vermelho" : "selo-amarelo"}>{a.severidade === "critico" ? "Crítico" : "Atenção"}</span>
                  <span className="text-slate-800">{a.mensagem}</span>
                </li>
              ))}
              {rel.alertas.length > 20 && <li className="px-4 py-2 text-xs text-slate-500">+ {rel.alertas.length - 20} alertas na planilha completa.</li>}
            </ul>
          )}
        </Secao>

        <Secao n={3} titulo="Presença da equipe">
          {rel.pessoas.length === 0 ? <Vazio texto="Sem SDRs, closers ou vendedores ativos no filtro." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Colaborador</th><th>Função</th><th className="text-right">Presente</th><th className="text-right">Atrasos</th><th className="text-right">Faltas</th><th className="text-right">Justificadas</th><th className="text-right">Folgas</th><th className="text-right">Assiduidade</th></tr></thead>
                <tbody>
                  {rel.pessoas.map((p) => {
                    const a = assiduidade(p);
                    return (
                      <tr key={p.colaborador_id}>
                        <td className="font-semibold text-slate-900">{p.nome}</td><td>{ROTULO_FUNCAO[p.funcao]}</td>
                        <td className="text-right">{p.dias_presente}</td><td className="text-right">{p.dias_atrasado}</td>
                        <td className={`text-right ${p.dias_ausente ? "font-bold text-red-700" : ""}`}>{p.dias_ausente}</td>
                        <td className="text-right">{p.dias_justificada}</td><td className="text-right">{p.dias_folga}</td>
                        <td className="text-right"><span className={a == null ? "selo-cinza" : a >= 95 ? "selo-verde" : a >= 85 ? "selo-amarelo" : "selo-vermelho"}>{pct(a)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        <Secao n={4} titulo="Produtividade individual">
          {rel.pessoas.length === 0 ? <Vazio texto="Sem dados." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Colaborador</th><th>Função</th><th className="text-right">Prospecções</th><th className="text-right">Ligações</th><th className="text-right">Contatos</th><th className="text-right">Agendadas</th><th className="text-right">Realizadas</th><th className="text-right">Vendas</th><th className="text-right">Faturamento</th><th className="text-right">Meta principal</th></tr></thead>
                <tbody>
                  {rel.pessoas.map((p) => (
                    <tr key={p.colaborador_id}>
                      <td className="font-semibold text-slate-900">{p.nome}</td><td>{ROTULO_FUNCAO[p.funcao]}</td>
                      <td className="text-right">{num(p.prospeccoes)}</td><td className="text-right">{num(p.ligacoes)}</td><td className="text-right">{num(p.contatos_efetivos)}</td>
                      <td className="text-right">{num(p.reunioes_agendadas)}</td><td className="text-right">{num(p.reunioes_realizadas)}</td>
                      <td className="text-right">{num(p.vendas)}</td><td className="text-right">{moeda(p.faturamento)}</td>
                      <td className="text-right"><span className={corSemaforo(p.semaforo)}>{p.atingimento == null ? "Sem meta" : pct(p.atingimento)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        <Secao n={5} titulo="Performance dos SDRs">
          {rel.sdrs.length === 0 ? <Vazio texto="Nenhum SDR no filtro." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>SDR</th><th className="text-right">Prospecções</th><th className="text-right">Conexão</th><th className="text-right">Contatos</th><th className="text-right">Agendadas</th><th className="text-right">Realizadas</th><th className="text-right">No-show</th><th className="text-right">Conversão</th><th className="text-right">Comparecimento</th><th className="text-right">Meta</th></tr></thead>
                <tbody>
                  {rel.sdrs.map((s) => (
                    <tr key={s.colaborador_id}>
                      <td className="font-semibold text-slate-900">{s.nome}</td><td className="text-right">{num(s.prospeccoes)}</td><td className="text-right">{pct(s.taxa_conexao)}</td>
                      <td className="text-right">{num(s.contatos_efetivos)}</td><td className="text-right">{num(s.reunioes_agendadas)}</td><td className="text-right">{num(s.reunioes_realizadas)}</td>
                      <td className="text-right">{num(s.no_show)}</td><td className="text-right">{pct(s.taxa_conversao)}</td><td className="text-right">{pct(s.taxa_comparecimento)}</td>
                      <td className="text-right"><span className={corSemaforo(s.semaforo)}>{s.atingimento == null ? "Sem meta" : pct(s.atingimento)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        <Secao n={6} titulo="Performance dos vendedores">
          {rel.vendedores.length === 0 ? <Vazio texto="Nenhum closer ou vendedor no filtro." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Vendedor</th><th className="text-right">Recebidas</th><th className="text-right">Realizadas</th><th className="text-right">Propostas</th><th className="text-right">Vendas</th><th className="text-right">Perdidas</th><th className="text-right">Conversão</th><th className="text-right">Ticket médio</th><th className="text-right">Faturamento</th><th className="text-right">Meta</th></tr></thead>
                <tbody>
                  {rel.vendedores.map((v) => (
                    <tr key={v.colaborador_id}>
                      <td className="font-semibold text-slate-900">{v.nome}</td><td className="text-right">{num(v.reunioes_recebidas)}</td><td className="text-right">{num(v.reunioes_realizadas)}</td>
                      <td className="text-right">{num(v.propostas)}</td><td className="text-right">{num(v.vendas)}</td><td className="text-right">{num(v.vendas_perdidas)}</td>
                      <td className="text-right">{pct(v.taxa_conversao)}</td><td className="text-right">{v.ticket_medio ? moeda(v.ticket_medio) : "—"}</td><td className="text-right">{moeda(v.faturamento)}</td>
                      <td className="text-right"><span className={corSemaforo(v.semaforo)}>{v.atingimento == null ? "Sem meta" : pct(v.atingimento)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        <Secao n={7} titulo="Vendas por operação">
          {rel.porOperacao.length === 0 ? <Vazio texto="Nenhuma venda no período." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Operação</th><th>Vendedores</th><th className="text-right">Vendas</th><th className="text-right">Faturamento</th></tr></thead>
                <tbody>
                  {rel.porOperacao.map((o) => (
                    <tr key={o.operacao}>
                      <td className="font-semibold text-slate-900">{o.operacao}</td><td>{o.vendedores}</td>
                      <td className="text-right">{num(o.vendas)}</td><td className="text-right font-semibold">{moeda(o.faturamento)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        <div className="grid gap-6 lg:grid-cols-2">
          <Secao n={8} titulo="Atingimento de metas">
            {rel.metas.length === 0 ? <Vazio texto="Nenhuma meta vale para este período." /> : (
              <div className="overflow-x-auto">
                <table className="tabela">
                  <thead><tr><th>Colaborador</th><th>Métrica</th><th className="text-right">Realizado</th><th className="text-right">Meta</th><th className="text-right">%</th></tr></thead>
                  <tbody>
                    {rel.metas.map((m, i) => (
                      <tr key={i}>
                        <td className="font-semibold text-slate-900">{m.nome}</td><td>{ROTULO_METRICA[m.metrica]}</td>
                        <td className="text-right">{fmt(m.metrica, m.realizado)}</td><td className="text-right">{fmt(m.metrica, m.meta)}</td>
                        <td className="text-right"><span className={corSemaforo(m.semaforo)}>{pct(m.atingimento)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>
          <div className="flex flex-col gap-6">
            <Secao n={9} titulo="Motivos de perda">
              {rel.motivos.length === 0 ? <Vazio texto="Nenhuma venda perdida no período." /> : (
                <ul className="divide-y divide-slate-200">
                  {rel.motivos.map((m) => (
                    <li key={m.motivo} className="flex justify-between px-4 py-2.5 text-sm"><span>{m.motivo}</span><strong>{num(m.quantidade)}</strong></li>
                  ))}
                </ul>
              )}
            </Secao>
            <Secao n={10} titulo="Gestão do líder">
              <div className="grid grid-cols-2 gap-px bg-slate-200">
                {[
                  ["Planos e PDIs em aberto", rel.lideranca.abertos],
                  ["Vencidos", rel.lideranca.vencidos],
                  ["Vencem em 7 dias", rel.lideranca.vencem_7_dias],
                  ["Feedbacks (30 dias)", rel.lideranca.feedbacks_30_dias],
                ].map(([t, v]) => (
                  <div key={t as string} className="bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
                    <p className="font-display text-2xl">{num(v)}</p>
                  </div>
                ))}
              </div>
            </Secao>
          </div>
        </div>
      </div>
    </>
  );
}
