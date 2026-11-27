import { isoLocal, parseISO } from "@/lib/formato";

export type ChaveMetaTime = "sdr_reunioes_feitas" | "vendas_faturamento";

/** Dias úteis (segunda a sexta) entre duas datas, inclusive */
export function diasUteis(inicio: string, fim: string): number {
  let n = 0;
  const d = parseISO(inicio);
  const f = parseISO(fim);
  while (d <= f) {
    const g = d.getDay();
    if (g !== 0 && g !== 6) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

/** Meta mensal proporcional ao período (dia, semana ou mês), pelos dias úteis */
export function metaDoPeriodo(valorMensal: number | null, inicio: string, fim: string): number | null {
  if (!valorMensal || valorMensal <= 0) return null;
  const d = parseISO(inicio);
  const primeiro = isoLocal(new Date(d.getFullYear(), d.getMonth(), 1));
  const ultimo = isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const doMes = Math.max(1, diasUteis(primeiro, ultimo));
  return Math.round(((valorMensal * diasUteis(inicio, fim)) / doMes) * 100) / 100;
}
