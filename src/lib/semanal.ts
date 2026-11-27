import { isoLocal, parseISO, somarDias } from "@/lib/formato";

export type CampoRito = { id: string; rotulo: string };
export type ModeloRito = { dia_semana: number; nome: string; objetivo: string; guia: string[]; campos: CampoRito[] };
export type RegistroRito = { id: string; dia_semana: number; respostas: Record<string, string>; registrado_por: string | null; atualizado_em: string };
export type Decisao = {
  id: string; equipe_id: string; data: string; dia_semana: number | null; texto: string; responsavel: string | null;
  prazo: string | null; status: "aberta" | "cumprida" | "cancelada"; criado_em: string;
};

export const DIAS_SEMANA = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta"];
export const DIAS_CURTOS = ["", "seg", "ter", "qua", "qui", "sex"];

/** Segunda-feira da semana de uma data */
export function segundaDe(iso: string): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoLocal(d);
}

/** Data do dia (1 = segunda … 5 = sexta) na semana */
export const dataDoDia = (segunda: string, dia: number) => somarDias(segunda, dia - 1);

export const fmtDiaMes = (iso: string) => {
  const d = parseISO(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export type SituacaoRito = "feito" | "atrasado" | "hoje" | "proximo";

export function situacao(feito: boolean, data: string, hoje: string): SituacaoRito {
  if (feito) return "feito";
  if (data < hoje) return "atrasado";
  if (data === hoje) return "hoje";
  return "proximo";
}

export const SELO_SITUACAO: Record<SituacaoRito, [string, string]> = {
  feito: ["selo-verde", "Feito"],
  atrasado: ["selo-vermelho", "Atrasado"],
  hoje: ["selo-amarelo", "Para hoje"],
  proximo: ["selo-cinza", "Próximo"],
};

/** Normaliza o modelo vindo do banco */
export function lerModelo(r: { dia_semana: number; nome: string; objetivo: string; guia: string[] | null; campos: unknown }): ModeloRito {
  const campos = Array.isArray(r.campos)
    ? (r.campos as { id?: unknown; rotulo?: unknown }[])
        .filter((c) => typeof c?.id === "string" && typeof c?.rotulo === "string")
        .map((c) => ({ id: c.id as string, rotulo: c.rotulo as string }))
    : [];
  return { dia_semana: r.dia_semana, nome: r.nome, objetivo: r.objetivo, guia: r.guia ?? [], campos };
}
