import { isoLocal, parseISO } from "@/lib/formato";

export type Ritual = {
  id: string; dia_semana: number; hora: string; titulo: string; local: string | null; local_detalhe: string | null; destaque: boolean; ativo: boolean;
};

export const DIAS = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

/** "09:30:00" → "9H30" (como no quadro do time) */
export const horaQuadro = (hora: string) => {
  const [h, m] = hora.split(":");
  return `${Number(h)}H${m}`;
};

/** Segunda-feira da semana de uma data */
export function segundaDaSemana(iso: string): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoLocal(d);
}

/** Data do encontro na semana que começa na segunda informada */
export function dataNaSemana(segunda: string, diaSemana: number): string {
  const d = parseISO(segunda);
  d.setDate(d.getDate() + diaSemana - 1);
  return isoLocal(d);
}

/** dia da semana ISO (1 = segunda … 7 = domingo) */
export const diaIso = (iso: string) => ((parseISO(iso).getDay() + 6) % 7) + 1;
