import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO, somarDias, timestampBR } from "@/lib/formato";
import { segundaDe } from "@/lib/semanal";

export type DadosMetaSemanal = {
  segunda: string;
  sexta: string;
  meta: number | null;
  realizado: number;
  vendas: number;
  passada: { meta: number | null; realizado: number } | null;
  /** Dias úteis passados (0 a 5) para o ritmo esperado */
  diasPassados: number;
  encerrada: boolean;
};

/** Faturamento do vendedor entre segunda 00:00 e sexta 23:59 da semana */
async function faturamentoSemana(supabase: SupabaseClient, colaboradorId: string, segunda: string) {
  const { data } = await supabase
    .from("reunioes")
    .select("valor")
    .eq("closer_id", colaboradorId)
    .eq("resultado", "venda")
    .gte("data_hora", timestampBR(segunda, "00:00"))
    .lt("data_hora", timestampBR(somarDias(segunda, 5), "00:00"));
  const lista = (data ?? []) as { valor: number | string | null }[];
  return { total: lista.reduce((a, r) => a + Number(r.valor ?? 0), 0), vendas: lista.length };
}

/** Meta semanal do vendedor na semana da data de referência (e como foi a semana anterior) */
export async function lerMetaSemanal(supabase: SupabaseClient, colaboradorId: string, dataRef: string = hojeISO()): Promise<DadosMetaSemanal> {
  const segunda = segundaDe(dataRef);
  const sexta = somarDias(segunda, 4);
  const anterior = somarDias(segunda, -7);
  const [{ data: metas, error }, atual, passada] = await Promise.all([
    supabase.from("metas_semanais").select("semana, valor").eq("colaborador_id", colaboradorId).in("semana", [segunda, anterior]),
    faturamentoSemana(supabase, colaboradorId, segunda),
    faturamentoSemana(supabase, colaboradorId, anterior),
  ]);
  const m = new Map(((error ? [] : metas) ?? []).map((x: { semana: string; valor: number | string }) => [x.semana, Number(x.valor)]));
  const hoje = hojeISO();
  const diasPassados = hoje < segunda ? 0 : hoje > sexta ? 5 : Math.min(5, Math.round((Date.parse(hoje) - Date.parse(segunda)) / 86400000) + 1);
  return {
    segunda,
    sexta,
    meta: m.get(segunda) ?? null,
    realizado: atual.total,
    vendas: atual.vendas,
    passada: m.has(anterior) || passada.total > 0 ? { meta: m.get(anterior) ?? null, realizado: passada.total } : null,
    diasPassados,
    encerrada: hoje > sexta,
  };
}
