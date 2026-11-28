export const FUNCOES = ["sdr", "closer", "sdr_closer", "inside_sales", "vendedor", "supervisor", "gestor"] as const;
/** Opções do cadastro (vendedor, supervisor e gestor ficam só para quem já tem) */
export const FUNCOES_CADASTRO = ["sdr", "closer", "sdr_closer", "inside_sales"] as const;
export const NIVEIS = ["gestor", "supervisor", "colaborador"] as const;
export type Funcao = (typeof FUNCOES)[number];
export type Nivel = (typeof NIVEIS)[number];

export const ROTULO_FUNCAO: Record<Funcao, string> = {
  sdr: "SDR",
  closer: "Closer",
  sdr_closer: "SDR/Closer",
  inside_sales: "Inside Sales",
  vendedor: "Vendedor",
  supervisor: "Supervisor",
  gestor: "Gestor",
};

/** Prospecta (entra no Painel dos SDRs) */
export const ehSdr = (f: string | null | undefined) => f === "sdr" || f === "sdr_closer" || f === "inside_sales";
/** Vende (entra em Vendas) */
export const ehVendedor = (f: string | null | undefined) => f === "closer" || f === "vendedor" || f === "sdr_closer" || f === "inside_sales";
/** Funções do time comercial (SDR, closer, vendedor e SDR/Closer) */
/**
 * Função da pessoa a partir dos papéis nas operações:
 * todos iguais = aquele papel; SDR + Closer = SDR/Closer; com Inside Sales misturado = Inside Sales (já faz os dois).
 */
export function funcaoDePapeis(papeis: string[]): "sdr" | "closer" | "sdr_closer" | "inside_sales" | null {
  if (!papeis.length) return null;
  if (papeis.includes("inside_sales")) return "inside_sales";
  const s = papeis.includes("sdr"), c = papeis.includes("closer");
  return s && c ? "sdr_closer" : s ? "sdr" : "closer";
}
export const FUNCOES_COMERCIAIS = ["sdr", "closer", "vendedor", "sdr_closer", "inside_sales"];

export const ROTULO_NIVEL: Record<Nivel, string> = {
  gestor: "Gestor (acesso total)",
  supervisor: "Supervisor (vê a própria equipe)",
  colaborador: "Colaborador (vê só os próprios dados)",
};

export const ROTULO_NIVEL_CURTO: Record<Nivel, string> = {
  gestor: "Gestor",
  supervisor: "Supervisor",
  colaborador: "Colaborador",
};

export const ROTULO_PRESENCA: Record<string, string> = {
  presente: "Presente",
  ausente: "Ausente",
  atrasado: "Atrasado",
  justificada: "Falta justificada",
  folga: "Folga",
};

export const ROTULO_STATUS_REUNIAO: Record<string, string> = {
  agendada: "Agendada",
  confirmada: "Confirmada",
  realizada: "Realizada",
  no_show: "No-show",
  cancelada: "Cancelada",
  remarcada: "Remarcada",
};

export const SELO_STATUS: Record<string, string> = {
  agendada: "selo-azul",
  confirmada: "selo-azul",
  realizada: "selo-verde",
  no_show: "selo-vermelho",
  cancelada: "selo-cinza",
  remarcada: "selo-amarelo",
};

export const ROTULO_RESULTADO: Record<string, string> = {
  pendente: "",
  em_negociacao: "Em negociação",
  proposta_enviada: "Proposta enviada",
  venda: "Venda",
  perdida: "Perdida",
  sem_fit: "Sem fit",
};

export const TIPOS_REGISTRO: [string, string, string][] = [
  ["feedback", "Feedback", "Retorno sobre uma situação, positivo ou de ajuste."],
  ["reconhecimento", "Reconhecimento", "Algo que a pessoa fez muito bem e merece registro."],
  ["ponto_melhoria", "Ponto de melhoria", "Comportamento ou habilidade a desenvolver."],
  ["advertencia", "Advertência", "Registro formal de algo que não pode se repetir."],
  ["plano_acao", "Plano de ação", "Ações combinadas com prazo para recuperar um resultado."],
  ["pdi", "PDI", "Plano de desenvolvimento individual: objetivos de crescimento com prazo."],
];

export const ROTULO_STATUS_REGISTRO: Record<string, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

export const ROTULO_REGISTRO: Record<string, string> = {
  feedback: "Feedback",
  reconhecimento: "Reconhecimento",
  ponto_melhoria: "Ponto de melhoria",
  advertencia: "Advertência",
  plano_acao: "Plano de ação",
  pdi: "PDI",
};

export const ROTULO_METRICA: Record<string, string> = {
  prospeccoes: "Prospecções",
  ligacoes: "Ligações",
  ligacoes_atendidas: "Ligações atendidas",
  mensagens: "Mensagens",
  contatos_efetivos: "Contatos efetivos",
  leads_trabalhados: "Leads trabalhados",
  leads_qualificados: "Leads qualificados",
  reunioes_agendadas: "Reuniões agendadas",
  reunioes_confirmadas: "Reuniões confirmadas",
  reunioes_realizadas: "Reuniões realizadas",
  propostas: "Propostas",
  vendas: "Vendas",
  faturamento: "Faturamento",
};
