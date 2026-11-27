import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO, somarDias, timestampBR } from "@/lib/formato";
import { segundaDe } from "@/lib/semanal";

export type DadosMetasSdr = {
  semana: { segunda: string; sexta: string; meta: number | null; realizado: number; passada: { meta: number | null; realizado: number } | null; diasPassados: number; encerrada: boolean };
  dia: { data: string; meta: number | null; realizado: number; ehHoje: boolean; anterior: { data: string; meta: number | null; realizado: number } | null };
};

/** Reuniões feitas (realizadas, sem no-show) pelo SDR entre duas datas (fim exclusivo) */
async function feitas(supabase: SupabaseClient, sdrId: string, de: string, ateExclusivo: string) {
  const { count } = await supabase
    .from("reunioes")
    .select("id", { count: "exact", head: true })
    .eq("sdr_id", sdrId)
    .eq("status", "realizada")
    .gte("data_hora", timestampBR(de, "00:00"))
    .lt("data_hora", timestampBR(ateExclusivo, "00:00"));
  return count ?? 0;
}

/** Dia útil anterior (pula sábado e domingo) */
function diaUtilAnterior(iso: string) {
  let d = somarDias(iso, -1);
  for (let i = 0; i < 3; i++) {
    const g = new Date(`${d}T12:00:00`).getDay();
    if (g !== 0 && g !== 6) break;
    d = somarDias(d, -1);
  }
  return d;
}

/** Metas semanal e diária do SDR (reuniões feitas), com o realizado e o período anterior para comparar */
export async function lerMetasSdr(supabase: SupabaseClient, sdrId: string, dataRef: string = hojeISO()): Promise<DadosMetasSdr> {
  const hoje = hojeISO();
  const segunda = segundaDe(dataRef);
  const sexta = somarDias(segunda, 4);
  const anteriorSeg = somarDias(segunda, -7);
  const dia = dataRef;
  const diaAnt = diaUtilAnterior(dia);

  const [{ data: metas, error }, semAtual, semPassada, diaAtual, diaPassado] = await Promise.all([
    supabase.from("metas_sdr").select("periodo, inicio, valor").eq("colaborador_id", sdrId).in("inicio", [segunda, anteriorSeg, dia, diaAnt]),
    feitas(supabase, sdrId, segunda, somarDias(segunda, 5)),
    feitas(supabase, sdrId, anteriorSeg, somarDias(anteriorSeg, 5)),
    feitas(supabase, sdrId, dia, somarDias(dia, 1)),
    feitas(supabase, sdrId, diaAnt, somarDias(diaAnt, 1)),
  ]);
  const m = new Map(((error ? [] : metas) ?? []).map((x: { periodo: string; inicio: string; valor: number }) => [`${x.periodo}|${x.inicio}`, Number(x.valor)]));
  const diasPassados = hoje < segunda ? 0 : hoje > sexta ? 5 : Math.min(5, Math.round((Date.parse(hoje) - Date.parse(segunda)) / 86400000) + 1);
  const metaDiaAnt = m.get(`diaria|${diaAnt}`) ?? null;

  return {
    semana: {
      segunda,
      sexta,
      meta: m.get(`semanal|${segunda}`) ?? null,
      realizado: semAtual,
      passada: m.has(`semanal|${anteriorSeg}`) || semPassada > 0 ? { meta: m.get(`semanal|${anteriorSeg}`) ?? null, realizado: semPassada } : null,
      diasPassados,
      encerrada: hoje > sexta,
    },
    dia: {
      data: dia,
      meta: m.get(`diaria|${dia}`) ?? null,
      realizado: diaAtual,
      ehHoje: dia === hoje,
      anterior: metaDiaAnt != null || diaPassado > 0 ? { data: diaAnt, meta: metaDiaAnt, realizado: diaPassado } : null,
    },
  };
}
