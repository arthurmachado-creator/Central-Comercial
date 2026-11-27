// Gera o Excel e o PDF do relatório com dados de TESTE (fictícios) e confere os arquivos.
// Rodar: npm run test:exportar   (os arquivos saem na pasta indicada em SAIDA, ou em tests/saida)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { relatorioExcel } from "../src/lib/exportar-excel";
import { relatorioPdf } from "../src/lib/exportar-pdf";
import type { Relatorio } from "../src/lib/relatorio";

const saida = process.env.SAIDA ?? join(process.cwd(), "tests", "saida");
mkdirSync(saida, { recursive: true });

const rel: Relatorio = {
  filtro: { periodo: "semana", data: "2026-11-26", equipe: null },
  inicio: "2026-11-23",
  fim: "2026-11-29",
  rotulo: "Semana de 23/11/2026 a 29/11/2026",
  equipeNome: null,
  geradoEm: new Date().toISOString(),
  resumo: {
    colaboradores: 4, presentes: 14, atrasados: 2, ausentes: 1, justificadas: 1, folgas: 0, sem_registro: 2, treinamentos_realizados: 1,
    participacao_treinamentos: 75, prospeccoes: 1240, ligacoes: 610, ligacoes_atendidas: 180, mensagens: 420, contatos_efetivos: 96,
    leads_trabalhados: 150, leads_qualificados: 40, reunioes_agendadas: 18, reunioes_confirmadas: 12, reunioes_realizadas: 11,
    reunioes_canceladas: 2, reunioes_remarcadas: 1, no_show: 3, taxa_comparecimento: 78.6, propostas: 7, negociacoes_abertas: 4,
    vendas: 3, vendas_perdidas: 2, faturamento: 27500, ticket_medio: 9166.67, taxa_conversao: 27.3, atingimento_metas: 86.4,
  },
  pessoas: [
    { colaborador_id: "1", nome: "Teste SDR Um", funcao: "sdr", dias_presente: 4, dias_ausente: 0, dias_atrasado: 1, dias_justificada: 0, dias_folga: 0, prospeccoes: 640, ligacoes: 320, contatos_efetivos: 50, reunioes_agendadas: 10, reunioes_realizadas: 6, vendas: 0, faturamento: 0, atingimento: 100, semaforo: "verde" },
    { colaborador_id: "2", nome: "Teste SDR Dois", funcao: "sdr", dias_presente: 3, dias_ausente: 1, dias_atrasado: 1, dias_justificada: 0, dias_folga: 0, prospeccoes: 600, ligacoes: 290, contatos_efetivos: 46, reunioes_agendadas: 8, reunioes_realizadas: 5, vendas: 0, faturamento: 0, atingimento: 80, semaforo: "amarelo" },
    { colaborador_id: "3", nome: "Teste Closer", funcao: "closer", dias_presente: 5, dias_ausente: 0, dias_atrasado: 0, dias_justificada: 0, dias_folga: 0, prospeccoes: 0, ligacoes: 0, contatos_efetivos: 0, reunioes_agendadas: 0, reunioes_realizadas: 11, vendas: 3, faturamento: 27500, atingimento: 55, semaforo: "vermelho" },
  ],
  sdrs: [
    { colaborador_id: "1", nome: "Teste SDR Um", prospeccoes: 640, ligacoes: 320, ligacoes_atendidas: 95, mensagens: 220, contatos_efetivos: 50, leads_qualificados: 22, reunioes_agendadas: 10, reunioes_confirmadas: 7, reunioes_realizadas: 6, no_show: 2, reunioes_perdidas: 3, taxa_conexao: 29.7, taxa_conversao: 20, taxa_comparecimento: 75, atingimento: 100, semaforo: "verde" },
  ],
  vendedores: [
    { colaborador_id: "3", nome: "Teste Closer", funcao: "closer", reunioes_recebidas: 14, reunioes_realizadas: 11, propostas: 7, negociacoes_abertas: 4, vendas: 3, vendas_perdidas: 2, faturamento: 27500, ticket_medio: 9166.67, taxa_conversao: 27.3, meta_faturamento: 50000, atingimento: 55, semaforo: "vermelho" },
  ],
  metas: [
    { colaborador_id: "1", nome: "Teste SDR Um", metrica: "reunioes_agendadas", realizado: 10, meta: 10, atingimento: 100, semaforo: "verde" },
    { colaborador_id: "3", nome: "Teste Closer", metrica: "faturamento", realizado: 27500, meta: 50000, atingimento: 55, semaforo: "vermelho" },
  ],
  motivos: [{ motivo: "Preço", quantidade: 2 }],
  porOperacao: [{ operacao: "Cliente Alfa", vendedores: "Gustavo", vendas: 1, faturamento: 5000 }],
  vendas: [{ data: "2026-11-27", cliente: "Lead · Empresa", vendedor: "Gustavo", operacao: "Cliente Alfa", valor: 5000 }],
  alertas: [
    { severidade: "critico", tipo: "vendedor_abaixo_meta", colaborador_id: "3", mensagem: "Teste Closer está em 55% da meta de faturamento da semana" },
    { severidade: "atencao", tipo: "atraso", colaborador_id: "2", mensagem: "Teste SDR Dois chegou atrasado hoje (08:32)" },
  ],
  lideranca: { abertos: 3, vencidos: 1, vencem_7_dias: 1, concluidos_30_dias: 2, feedbacks_30_dias: 6 },
};

async function main() {
const xlsx = await relatorioExcel(rel);
writeFileSync(join(saida, "teste-relatorio.xlsx"), xlsx);
const wb = new ExcelJS.Workbook();
await wb.xlsx.load(xlsx as unknown as ArrayBuffer);
const abas = wb.worksheets.map((w) => w.name);
const fat = wb.getWorksheet("Resumo")!.getColumn(1).values.findIndex((v) => v === "Faturamento (R$)");
console.log(`Excel OK: ${xlsx.length} bytes, abas: ${abas.join(", ")}`);
if (abas.length !== 10 || fat < 0) throw new Error("Excel incompleto");

const pdf = await relatorioPdf(rel);
writeFileSync(join(saida, "teste-relatorio.pdf"), pdf);
if (pdf.subarray(0, 4).toString() !== "%PDF") throw new Error("PDF inválido");
console.log(`PDF OK: ${pdf.length} bytes`);
console.log(`Arquivos em: ${saida}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
