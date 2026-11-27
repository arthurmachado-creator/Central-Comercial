import ExcelJS from "exceljs";
import type { Relatorio } from "@/lib/relatorio";
import { assiduidade } from "@/lib/relatorio";
import { ROTULO_FUNCAO, ROTULO_METRICA } from "@/lib/rotulos";
import { FUSO } from "@/lib/formato";

const PRETO = "FF0B0B0B";
const LIMAO = "FFC8D43A";
const MOEDA = '"R$" #,##0.00';
const PCT = '0.0"%"';

type Coluna = { titulo: string; largura?: number; formato?: string };

function aba(wb: ExcelJS.Workbook, nome: string, titulo: string, rel: Relatorio, colunas: Coluna[], linhas: (string | number | null)[][]) {
  const ws = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 4 }] });
  ws.getCell("A1").value = "GRUPO SILVA · CENTRAL COMERCIAL";
  ws.getCell("A1").font = { bold: true, color: { argb: LIMAO }, size: 10 };
  ws.getCell("A2").value = titulo;
  ws.getCell("A2").font = { bold: true, size: 14, color: { argb: "FFFAFAFA" } };
  ws.getCell("A3").value = `${rel.rotulo}${rel.equipeNome ? " · Equipe " + rel.equipeNome : ""}`;
  ws.getCell("A3").font = { size: 10, color: { argb: "FFBDBDBD" } };
  for (let r = 1; r <= 3; r++) {
    for (let c = 1; c <= Math.max(colunas.length, 4); c++) ws.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: PRETO } };
  }
  const cab = ws.getRow(4);
  colunas.forEach((c, i) => {
    const cel = cab.getCell(i + 1);
    cel.value = c.titulo;
    cel.font = { bold: true, color: { argb: PRETO } };
    cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: LIMAO } };
    cel.alignment = { vertical: "middle", wrapText: true };
    ws.getColumn(i + 1).width = c.largura ?? 16;
    if (c.formato) ws.getColumn(i + 1).numFmt = c.formato;
  });
  cab.height = 22;
  if (linhas.length === 0) {
    ws.getCell(5, 1).value = "Sem dados no período.";
    ws.getCell(5, 1).font = { italic: true, color: { argb: "FF6F6F6F" } };
  }
  linhas.forEach((l, i) => {
    const row = ws.getRow(5 + i);
    l.forEach((v, j) => (row.getCell(j + 1).value = v ?? null));
  });
  if (linhas.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + linhas.length, column: colunas.length } };
}

export async function relatorioExcel(rel: Relatorio): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Central Comercial · Grupo Silva";
  wb.created = new Date();
  const r = rel.resumo;
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

  aba(wb, "Resumo", "Resultado geral da operação", rel, [{ titulo: "Indicador", largura: 34 }, { titulo: "Valor", largura: 18 }], [
    ["Período", `${rel.inicio} a ${rel.fim}`],
    ["Gerado em", new Date(rel.geradoEm).toLocaleString("pt-BR", { timeZone: FUSO })],
    ["Colaboradores ativos", n(r.colaboradores)],
    ["Presenças (dias)", (n(r.presentes) ?? 0) + (n(r.atrasados) ?? 0)],
    ["Atrasos", n(r.atrasados)],
    ["Faltas", n(r.ausentes)],
    ["Faltas justificadas", n(r.justificadas)],
    ["Dias sem registro de presença", n(r.sem_registro)],
    ["Treinamentos realizados", n(r.treinamentos_realizados)],
    ["Participação em treinamentos (%)", n(r.participacao_treinamentos)],
    ["Prospecções", n(r.prospeccoes)],
    ["Ligações", n(r.ligacoes)],
    ["Ligações atendidas", n(r.ligacoes_atendidas)],
    ["Mensagens", n(r.mensagens)],
    ["Contatos efetivos", n(r.contatos_efetivos)],
    ["Leads qualificados", n(r.leads_qualificados)],
    ["Reuniões agendadas", n(r.reunioes_agendadas)],
    ["Reuniões confirmadas", n(r.reunioes_confirmadas)],
    ["Reuniões realizadas", n(r.reunioes_realizadas)],
    ["No-show", n(r.no_show)],
    ["Reuniões canceladas", n(r.reunioes_canceladas)],
    ["Reuniões remarcadas", n(r.reunioes_remarcadas)],
    ["Taxa de comparecimento (%)", n(r.taxa_comparecimento)],
    ["Propostas enviadas", n(r.propostas)],
    ["Negociações abertas", n(r.negociacoes_abertas)],
    ["Vendas fechadas", n(r.vendas)],
    ["Vendas perdidas", n(r.vendas_perdidas)],
    ["Taxa de conversão (%)", n(r.taxa_conversao)],
    ["Faturamento (R$)", n(r.faturamento)],
    ["Ticket médio (R$)", n(r.ticket_medio)],
    ["Atingimento das metas (%)", n(r.atingimento_metas)],
  ]);

  aba(wb, "Presença", "Presença da equipe", rel,
    [{ titulo: "Colaborador", largura: 28 }, { titulo: "Função" }, { titulo: "Presente" }, { titulo: "Atrasos" }, { titulo: "Faltas" }, { titulo: "Justificadas" }, { titulo: "Folgas" }, { titulo: "Assiduidade (%)", formato: PCT }],
    rel.pessoas.map((p) => [p.nome, ROTULO_FUNCAO[p.funcao], p.dias_presente, p.dias_atrasado, p.dias_ausente, p.dias_justificada, p.dias_folga, assiduidade(p)]));

  aba(wb, "Produtividade", "Produtividade individual", rel,
    [{ titulo: "Colaborador", largura: 28 }, { titulo: "Função" }, { titulo: "Prospecções" }, { titulo: "Ligações" }, { titulo: "Contatos efetivos" }, { titulo: "Reuniões agendadas" }, { titulo: "Reuniões realizadas" }, { titulo: "Vendas" }, { titulo: "Faturamento", formato: MOEDA, largura: 18 }, { titulo: "Atingimento (%)", formato: PCT }],
    rel.pessoas.map((p) => [p.nome, ROTULO_FUNCAO[p.funcao], p.prospeccoes, p.ligacoes, p.contatos_efetivos, p.reunioes_agendadas, p.reunioes_realizadas, p.vendas, p.faturamento, p.atingimento]));

  aba(wb, "SDRs", "Performance dos SDRs", rel,
    [{ titulo: "SDR", largura: 28 }, { titulo: "Prospecções" }, { titulo: "Ligações" }, { titulo: "Atendidas" }, { titulo: "Conexão (%)", formato: PCT }, { titulo: "Mensagens" }, { titulo: "Contatos efetivos" }, { titulo: "Leads qualificados" }, { titulo: "Agendadas" }, { titulo: "Confirmadas" }, { titulo: "Realizadas" }, { titulo: "No-show" }, { titulo: "Perdidas" }, { titulo: "Conversão (%)", formato: PCT }, { titulo: "Comparecimento (%)", formato: PCT }, { titulo: "Atingimento (%)", formato: PCT }],
    rel.sdrs.map((s) => [s.nome, s.prospeccoes, s.ligacoes, s.ligacoes_atendidas, s.taxa_conexao, s.mensagens, s.contatos_efetivos, s.leads_qualificados, s.reunioes_agendadas, s.reunioes_confirmadas, s.reunioes_realizadas, s.no_show, s.reunioes_perdidas, s.taxa_conversao, s.taxa_comparecimento, s.atingimento]));

  aba(wb, "Vendedores", "Performance dos vendedores", rel,
    [{ titulo: "Vendedor", largura: 28 }, { titulo: "Função" }, { titulo: "Recebidas" }, { titulo: "Realizadas" }, { titulo: "Propostas" }, { titulo: "Negociações abertas" }, { titulo: "Vendas" }, { titulo: "Perdidas" }, { titulo: "Conversão (%)", formato: PCT }, { titulo: "Ticket médio", formato: MOEDA, largura: 18 }, { titulo: "Faturamento", formato: MOEDA, largura: 18 }, { titulo: "Meta", formato: MOEDA, largura: 18 }, { titulo: "Atingimento (%)", formato: PCT }],
    rel.vendedores.map((v) => [v.nome, ROTULO_FUNCAO[v.funcao], v.reunioes_recebidas, v.reunioes_realizadas, v.propostas, v.negociacoes_abertas, v.vendas, v.vendas_perdidas, v.taxa_conversao, v.ticket_medio, v.faturamento, v.meta_faturamento, v.atingimento]));

  aba(wb, "Vendas por operação", "Vendas por operação (para quem foi vendido)", rel,
    [{ titulo: "Operação", largura: 30 }, { titulo: "Vendedores", largura: 40 }, { titulo: "Vendas" }, { titulo: "Faturamento", formato: MOEDA, largura: 18 }],
    rel.porOperacao.map((o) => [o.operacao, o.vendedores, o.vendas, o.faturamento]));

  aba(wb, "Vendas", "Vendas fechadas no período", rel,
    [{ titulo: "Data", largura: 12 }, { titulo: "Cliente", largura: 36 }, { titulo: "Vendedor", largura: 26 }, { titulo: "Operação", largura: 28 }, { titulo: "Valor", formato: MOEDA, largura: 18 }],
    rel.vendas.map((v) => [v.data.split("-").reverse().join("/"), v.cliente, v.vendedor, v.operacao, v.valor]));

  aba(wb, "Metas", "Atingimento de metas", rel,
    [{ titulo: "Colaborador", largura: 28 }, { titulo: "Métrica", largura: 22 }, { titulo: "Realizado" }, { titulo: "Meta" }, { titulo: "Atingimento (%)", formato: PCT }, { titulo: "Semáforo" }],
    rel.metas.map((m) => [m.nome, ROTULO_METRICA[m.metrica], m.realizado, m.meta, m.atingimento, m.semaforo === "verde" ? "Verde" : m.semaforo === "amarelo" ? "Amarelo" : "Vermelho"]));

  aba(wb, "Motivos de perda", "Motivos de perda", rel, [{ titulo: "Motivo", largura: 34 }, { titulo: "Quantidade" }], rel.motivos.map((m) => [m.motivo, m.quantidade]));

  aba(wb, "Pontos de atenção", "Pontos de atenção", rel, [{ titulo: "Severidade", largura: 12 }, { titulo: "Alerta", largura: 100 }],
    rel.alertas.map((a) => [a.severidade === "critico" ? "Crítico" : "Atenção", a.mensagem]));

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}
