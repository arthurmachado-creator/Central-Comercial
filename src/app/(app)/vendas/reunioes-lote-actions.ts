"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehUUID, hojeISO, mensagemErro, timestampBR } from "@/lib/formato";

export type EstadoLote = { erro?: string; ok?: string; loteId?: string; campos?: Record<string, string> } | undefined;

const qtd = (rotulo: string) =>
  z.string().optional().transform((v) => (v ? Number(v.replace(/\D/g, "")) : 0))
    .refine((n) => Number.isInteger(n) && n >= 0 && n <= 300, `${rotulo}: use um número de 0 a 300.`);

const schema = z.object({
  pessoa: z.string().refine(ehUUID, "Escolha quem fez as reuniões."),
  papel: z.enum(["sdr", "closer", "ambos"], { error: "Escolha se a pessoa atuou como SDR ou closer." }),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  realizadas: qtd("Reuniões feitas"),
  no_show: qtd("No-show"),
  canceladas: qtd("Canceladas"),
  reagendadas: qtd("Reagendadas"),
  operacao: z.string().trim().max(120, "Nome da operação muito longo.").optional().transform((v) => (v ? v : null)),
});

/** Lança de uma vez as reuniões do dia de uma pessoa (feitas, no-show, canceladas) */
export async function registrarReunioesLote(_: EstadoLote, form: FormData): Promise<EstadoLote> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor lançam reuniões em lote." };
  const chaves = ["pessoa", "papel", "data", "realizadas", "no_show", "canceladas", "reagendadas", "operacao"];
  const bruto = Object.fromEntries(chaves.map((k) => [k, (form.get(k) as string | null) ?? undefined]));
  const campos = Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, v ?? ""])) as Record<string, string>;
  const p = schema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message, campos };
  const d = p.data;
  if (d.data > hojeISO()) return { erro: "A data não pode ser no futuro.", campos };
  const total = d.realizadas + d.no_show + d.canceladas + d.reagendadas;
  if (total === 0) return { erro: "Informe pelo menos uma reunião (feita, no-show, cancelada ou reagendada).", campos };

  const loteId = randomUUID();
  const base = {
    lead_nome: "Lançamento em lote",
    sdr_id: d.papel === "closer" ? null : d.pessoa,
    closer_id: d.papel === "sdr" ? null : d.pessoa,
    agendada_em: d.data,
    data_hora: timestampBR(d.data, "12:00"),
    operacao: d.operacao,
    lote_id: loteId,
    observacoes: "Lançado em lote (Registrar reuniões).",
  };
  const linhas = [
    ...Array.from({ length: d.realizadas }, () => ({ ...base, status: "realizada" })),
    ...Array.from({ length: d.no_show }, () => ({ ...base, status: "no_show" })),
    ...Array.from({ length: d.canceladas }, () => ({ ...base, status: "cancelada" })),
    ...Array.from({ length: d.reagendadas }, () => ({ ...base, status: "remarcada" })),
  ];
  const { error } = await supabase.from("reunioes").insert(linhas);
  if (error) return { erro: mensagemErro(error), campos };
  ["/vendas", "/sdr", "/performance", "/relatorios", "/", "/vendas/registrar-reunioes"].forEach((c) => revalidatePath(c));
  return {
    ok: `Lançado para ${d.data.split("-").reverse().join("/")}: ${d.realizadas} ${d.realizadas === 1 ? "feita" : "feitas"}, ${d.no_show} no-show, ${d.canceladas} ${d.canceladas === 1 ? "cancelada" : "canceladas"}, ${d.reagendadas} ${d.reagendadas === 1 ? "reagendada" : "reagendadas"}.`,
    loteId,
  };
}

/** Desfaz um lançamento em lote inteiro */
export async function desfazerLote(loteId: string): Promise<{ erro?: string; ok?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor desfazem lançamentos." };
  if (!ehUUID(loteId)) return { erro: "Lançamento inválido." };
  const { data, error } = await supabase.from("reunioes").delete().eq("lote_id", loteId).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Nada para desfazer (já foi apagado ou você não tem acesso)." };
  ["/vendas", "/sdr", "/performance", "/relatorios", "/", "/vendas/registrar-reunioes"].forEach((c) => revalidatePath(c));
  return { ok: `Lançamento desfeito (${data.length} reuniões apagadas).` };
}
