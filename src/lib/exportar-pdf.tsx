import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import type { Relatorio } from "@/lib/relatorio";
import { assiduidade, ROT_PERIODO } from "@/lib/relatorio";
import { ROTULO_FUNCAO, ROTULO_METRICA } from "@/lib/rotulos";
import { FUSO, moeda, num, pct } from "@/lib/formato";

const C = { preto: "#0b0b0b", limao: "#c8d43a", cinza: "#6f6f6f", linha: "#e2e2e2", fundo: "#f6f6f2", verde: "#1d8a4a", amarelo: "#a86d00", vermelho: "#c0362c" };

const s = StyleSheet.create({
  pagina: { paddingTop: 0, paddingBottom: 36, paddingHorizontal: 0, fontSize: 8.5, fontFamily: "Helvetica", color: C.preto },
  topo: { backgroundColor: C.preto, paddingVertical: 18, paddingHorizontal: 32, marginBottom: 16 },
  marca: { color: C.limao, fontSize: 8, fontFamily: "Helvetica-Bold", letterSpacing: 2 },
  titulo: { color: "#ffffff", fontSize: 20, fontFamily: "Helvetica-Bold", textTransform: "uppercase", marginTop: 4 },
  sub: { color: "#bdbdbd", fontSize: 9, marginTop: 3 },
  corpo: { paddingHorizontal: 32 },
  secao: { marginBottom: 14 },
  secaoTitulo: { flexDirection: "row", alignItems: "baseline", borderBottomWidth: 2, borderBottomColor: C.limao, paddingBottom: 3, marginBottom: 6 },
  secaoNum: { fontFamily: "Helvetica-Bold", fontSize: 11, color: C.preto, marginRight: 6, backgroundColor: C.limao, paddingHorizontal: 3 },
  secaoTxt: { fontFamily: "Helvetica-Bold", fontSize: 11, textTransform: "uppercase" },
  kpis: { flexDirection: "row", flexWrap: "wrap" },
  kpi: { width: "25%", padding: 6, borderWidth: 0.5, borderColor: C.linha, backgroundColor: C.fundo },
  kpiRot: { fontSize: 6.5, color: C.cinza, textTransform: "uppercase", fontFamily: "Helvetica-Bold" },
  kpiVal: { fontSize: 14, fontFamily: "Helvetica-Bold", marginTop: 2 },
  kpiSub: { fontSize: 6.5, color: C.cinza, marginTop: 1 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.linha, paddingVertical: 3 },
  th: { flexDirection: "row", backgroundColor: C.preto, paddingVertical: 4 },
  thTxt: { color: C.limao, fontFamily: "Helvetica-Bold", fontSize: 7, textTransform: "uppercase", paddingHorizontal: 3 },
  td: { paddingHorizontal: 3 },
  vazio: { color: C.cinza, fontStyle: "italic", paddingVertical: 4 },
  alerta: { flexDirection: "row", paddingVertical: 2.5, borderBottomWidth: 0.5, borderBottomColor: C.linha },
  rodape: { position: "absolute", bottom: 14, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: C.cinza },
});

type Col = { t: string; w: number; dir?: boolean };

function Tabela({ cols, linhas, cores }: { cols: Col[]; linhas: (string | number)[][]; cores?: (string | undefined)[][] }) {
  if (!linhas.length) return <Text style={s.vazio}>Sem dados no período.</Text>;
  return (
    <View>
      <View style={s.th}>
        {cols.map((c) => <Text key={c.t} style={[s.thTxt, { width: `${c.w}%`, textAlign: c.dir ? "right" : "left" }]}>{c.t}</Text>)}
      </View>
      {linhas.map((l, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {l.map((v, j) => (
            <Text key={j} style={[s.td, { width: `${cols[j].w}%`, textAlign: cols[j].dir ? "right" : "left", color: cores?.[i]?.[j] ?? C.preto, fontFamily: j === 0 ? "Helvetica-Bold" : "Helvetica" }]}>{String(v)}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Secao({ n, titulo, children, quebra }: { n: number; titulo: string; children: React.ReactNode; quebra?: boolean }) {
  return (
    <View style={s.secao} break={quebra}>
      <View style={s.secaoTitulo} wrap={false}>
        <Text style={s.secaoNum}>{String(n).padStart(2, "0")}</Text>
        <Text style={s.secaoTxt}>{titulo}</Text>
      </View>
      {children}
    </View>
  );
}

const corSem = (sem: string) => (sem === "verde" ? C.verde : sem === "amarelo" ? C.amarelo : sem === "vermelho" ? C.vermelho : C.cinza);
const ating = (a: number | null) => (a == null ? "Sem meta" : pct(a));

function RelatorioPdf({ rel }: { rel: Relatorio }) {
  const r = rel.resumo;
  const gerado = new Date(rel.geradoEm).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
  const kpis: [string, string, string][] = [
    ["Colaboradores", num(r.colaboradores), `${num(r.sem_registro)} dias sem registro`],
    ["Presenças", num(Number(r.presentes ?? 0) + Number(r.atrasados ?? 0)), `${num(r.atrasados)} com atraso`],
    ["Faltas", num(r.ausentes), `${num(r.justificadas)} justificadas`],
    ["Treinamentos", num(r.treinamentos_realizados), `Participação ${pct(r.participacao_treinamentos)}`],
    ["Prospecções", num(r.prospeccoes), `${num(r.ligacoes)} ligações`],
    ["Contatos efetivos", num(r.contatos_efetivos), `${num(r.mensagens)} mensagens`],
    ["Reuniões agendadas", num(r.reunioes_agendadas), `${num(r.reunioes_confirmadas)} confirmadas`],
    ["Reuniões realizadas", num(r.reunioes_realizadas), `Comparecimento ${pct(r.taxa_comparecimento)}`],
    ["No-show / canceladas", `${num(r.no_show)} / ${num(r.reunioes_canceladas)}`, `${num(r.reunioes_remarcadas)} remarcadas`],
    ["Propostas", num(r.propostas), `${num(r.negociacoes_abertas)} negociações abertas`],
    ["Vendas", num(r.vendas), `Conversão ${pct(r.taxa_conversao)}`],
    ["Faturamento", moeda(r.faturamento), `Ticket ${r.ticket_medio ? moeda(r.ticket_medio) : "—"} · Metas ${pct(r.atingimento_metas)}`],
  ];

  return (
    <Document title={`${ROT_PERIODO[rel.filtro.periodo]} · ${rel.rotulo}`} author="Central Comercial · Grupo Silva">
      <Page size="A4" orientation="landscape" style={s.pagina}>
        <View style={s.topo} fixed>
          <Text style={s.marca}>GRUPO SILVA · CENTRAL COMERCIAL</Text>
          <Text style={s.titulo}>{ROT_PERIODO[rel.filtro.periodo]}</Text>
          <Text style={s.sub}>{rel.rotulo}{rel.equipeNome ? ` · Equipe ${rel.equipeNome}` : " · Toda a operação"} · gerado em {gerado}</Text>
        </View>
        <View style={s.corpo}>
          <Secao n={1} titulo="Resultado geral da operação">
            <View style={s.kpis}>
              {kpis.map(([t, v, sub]) => (
                <View key={t} style={s.kpi}>
                  <Text style={s.kpiRot}>{t}</Text>
                  <Text style={s.kpiVal}>{v}</Text>
                  <Text style={s.kpiSub}>{sub}</Text>
                </View>
              ))}
            </View>
          </Secao>

          <Secao n={2} titulo="Principais pontos de atenção">
            {rel.alertas.length === 0 ? <Text style={s.vazio}>Nenhum alerta no fechamento do período.</Text> : rel.alertas.slice(0, 15).map((a, i) => (
              <View key={i} style={s.alerta} wrap={false}>
                <Text style={{ width: 52, fontFamily: "Helvetica-Bold", color: a.severidade === "critico" ? C.vermelho : C.amarelo }}>{a.severidade === "critico" ? "CRÍTICO" : "ATENÇÃO"}</Text>
                <Text style={{ flex: 1 }}>{a.mensagem}</Text>
              </View>
            ))}
            {rel.alertas.length > 15 && <Text style={s.vazio}>+ {rel.alertas.length - 15} alertas na planilha em Excel.</Text>}
          </Secao>

          <Secao n={3} titulo="Presença da equipe">
            <Tabela
              cols={[{ t: "Colaborador", w: 28 }, { t: "Função", w: 14 }, { t: "Presente", w: 10, dir: true }, { t: "Atrasos", w: 10, dir: true }, { t: "Faltas", w: 10, dir: true }, { t: "Justificadas", w: 10, dir: true }, { t: "Folgas", w: 8, dir: true }, { t: "Assiduidade", w: 10, dir: true }]}
              linhas={rel.pessoas.map((p) => [p.nome, ROTULO_FUNCAO[p.funcao], p.dias_presente, p.dias_atrasado, p.dias_ausente, p.dias_justificada, p.dias_folga, pct(assiduidade(p))])}
              cores={rel.pessoas.map((p) => [undefined, undefined, undefined, undefined, p.dias_ausente ? C.vermelho : undefined])}
            />
          </Secao>

          <Secao n={4} titulo="Produtividade individual">
            <Tabela
              cols={[{ t: "Colaborador", w: 22 }, { t: "Função", w: 10 }, { t: "Prospecções", w: 9, dir: true }, { t: "Ligações", w: 8, dir: true }, { t: "Contatos", w: 8, dir: true }, { t: "Agendadas", w: 9, dir: true }, { t: "Realizadas", w: 9, dir: true }, { t: "Vendas", w: 7, dir: true }, { t: "Faturamento", w: 9, dir: true }, { t: "Meta", w: 9, dir: true }]}
              linhas={rel.pessoas.map((p) => [p.nome, ROTULO_FUNCAO[p.funcao], num(p.prospeccoes), num(p.ligacoes), num(p.contatos_efetivos), num(p.reunioes_agendadas), num(p.reunioes_realizadas), num(p.vendas), moeda(p.faturamento), ating(p.atingimento)])}
              cores={rel.pessoas.map((p) => [...Array(9).fill(undefined), corSem(p.semaforo)])}
            />
          </Secao>

          <Secao n={5} titulo="Performance dos SDRs">
            <Tabela
              cols={[{ t: "SDR", w: 20 }, { t: "Prospecções", w: 9, dir: true }, { t: "Conexão", w: 8, dir: true }, { t: "Contatos", w: 8, dir: true }, { t: "Agendadas", w: 9, dir: true }, { t: "Realizadas", w: 9, dir: true }, { t: "No-show", w: 8, dir: true }, { t: "Conversão", w: 9, dir: true }, { t: "Comparec.", w: 10, dir: true }, { t: "Meta", w: 10, dir: true }]}
              linhas={rel.sdrs.map((x) => [x.nome, num(x.prospeccoes), pct(x.taxa_conexao), num(x.contatos_efetivos), num(x.reunioes_agendadas), num(x.reunioes_realizadas), num(x.no_show), pct(x.taxa_conversao), pct(x.taxa_comparecimento), ating(x.atingimento)])}
              cores={rel.sdrs.map((x) => [...Array(9).fill(undefined), corSem(x.semaforo)])}
            />
          </Secao>

          <Secao n={6} titulo="Performance dos vendedores">
            <Tabela
              cols={[{ t: "Vendedor", w: 20 }, { t: "Recebidas", w: 8, dir: true }, { t: "Realizadas", w: 8, dir: true }, { t: "Propostas", w: 8, dir: true }, { t: "Vendas", w: 7, dir: true }, { t: "Perdidas", w: 7, dir: true }, { t: "Conversão", w: 8, dir: true }, { t: "Ticket médio", w: 11, dir: true }, { t: "Faturamento", w: 12, dir: true }, { t: "Meta", w: 11, dir: true }]}
              linhas={rel.vendedores.map((v) => [v.nome, num(v.reunioes_recebidas), num(v.reunioes_realizadas), num(v.propostas), num(v.vendas), num(v.vendas_perdidas), pct(v.taxa_conversao), v.ticket_medio ? moeda(v.ticket_medio) : "—", moeda(v.faturamento), ating(v.atingimento)])}
              cores={rel.vendedores.map((v) => [...Array(9).fill(undefined), corSem(v.semaforo)])}
            />
          </Secao>

          <Secao n={7} titulo="Vendas por operação (para quem foi vendido)">
            <Tabela
              cols={[{ t: "Operação", w: 30 }, { t: "Vendedores", w: 40 }, { t: "Vendas", w: 12, dir: true }, { t: "Faturamento", w: 18, dir: true }]}
              linhas={rel.porOperacao.map((o) => [o.operacao, o.vendedores, num(o.vendas), moeda(o.faturamento)])}
            />
          </Secao>

          <Secao n={8} titulo="Atingimento de metas">
            <Tabela
              cols={[{ t: "Colaborador", w: 30 }, { t: "Métrica", w: 25 }, { t: "Realizado", w: 15, dir: true }, { t: "Meta", w: 15, dir: true }, { t: "Atingimento", w: 15, dir: true }]}
              linhas={rel.metas.map((m) => [m.nome, ROTULO_METRICA[m.metrica], m.metrica === "faturamento" ? moeda(m.realizado) : num(m.realizado), m.metrica === "faturamento" ? moeda(m.meta) : num(m.meta), pct(m.atingimento)])}
              cores={rel.metas.map((m) => [undefined, undefined, undefined, undefined, corSem(m.semaforo)])}
            />
          </Secao>

          <Secao n={9} titulo="Motivos de perda e gestão do líder">
            <View style={{ flexDirection: "row" }}>
              <View style={{ width: "48%", marginRight: "4%" }}>
                <Tabela cols={[{ t: "Motivo de perda", w: 75 }, { t: "Qtd.", w: 25, dir: true }]} linhas={rel.motivos.map((m) => [m.motivo, num(m.quantidade)])} />
              </View>
              <View style={{ width: "48%" }}>
                <Tabela
                  cols={[{ t: "Acompanhamento do líder", w: 75 }, { t: "Qtd.", w: 25, dir: true }]}
                  linhas={[
                    ["Planos e PDIs em aberto", num(rel.lideranca.abertos)],
                    ["Vencidos", num(rel.lideranca.vencidos)],
                    ["Vencem em 7 dias", num(rel.lideranca.vencem_7_dias)],
                    ["Concluídos nos últimos 30 dias", num(rel.lideranca.concluidos_30_dias)],
                    ["Feedbacks nos últimos 30 dias", num(rel.lideranca.feedbacks_30_dias)],
                  ]}
                />
              </View>
            </View>
          </Secao>
        </View>
        <View style={s.rodape} fixed>
          <Text>Central Comercial · Grupo Silva · {rel.inicio === rel.fim ? rel.inicio.split("-").reverse().join("/") : `${rel.inicio.split("-").reverse().join("/")} a ${rel.fim.split("-").reverse().join("/")}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function relatorioPdf(rel: Relatorio): Promise<Buffer> {
  return renderToBuffer(<RelatorioPdf rel={rel} />);
}
