"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirGestor } from "@/lib/sessao";
import { FUNCOES } from "@/lib/rotulos";
import { ehUUID, hojeISO, lerMoeda, mensagemErro, somarDias } from "@/lib/formato";

export type EstadoMeta = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const METRICAS = [
  "prospeccoes", "ligacoes", "ligacoes_atendidas", "mensagens", "contatos_efetivos", "leads_trabalhados", "leads_qualificados",
  "reunioes_agendadas", "reunioes_confirmadas", "reunioes_realizadas", "propostas", "vendas", "faturamento",
] as const;

const uuidOpc = z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Seleção inválida.");

const metaSchema = z
  .object({
    escopo: z.enum(["geral", "funcao", "equipe", "individual"], { errorMap: () => ({ message: "Escolha para quem é a meta." }) }),
    funcao: z.enum(FUNCOES).optional().or(z.literal("").transform(() => undefined)),
    equipe_id: uuidOpc,
    colaborador_id: uuidOpc,
    periodo: z.enum(["diaria", "semanal", "mensal"], { errorMap: () => ({ message: "Escolha o período da meta." }) }),
    metrica: z.enum(METRICAS, { errorMap: () => ({ message: "Escolha a métrica." }) }),
    valor: z.string().transform(lerMoeda).refine((v) => v !== null && Number.isFinite(v) && v > 0, "O valor da meta precisa ser maior que zero."),
    vigencia_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o início da vigência."),
    vigencia_fim: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Fim da vigência inválido."),
  })
  .superRefine((d, ctx) => {
    if (d.escopo === "funcao" && !d.funcao) ctx.addIssue({ code: "custom", message: "Escolha a função." });
    if (d.escopo === "equipe" && !d.equipe_id) ctx.addIssue({ code: "custom", message: "Escolha a equipe." });
    if (d.escopo === "individual" && !d.colaborador_id) ctx.addIssue({ code: "custom", message: "Escolha o colaborador." });
    if (d.vigencia_fim && d.vigencia_fim < d.vigencia_inicio) ctx.addIssue({ code: "custom", message: "O fim da vigência precisa ser depois do início." });
    if (d.metrica !== "faturamento" && !Number.isInteger(d.valor)) ctx.addIssue({ code: "custom", message: "Para esta métrica use um número inteiro." });
  })
  .transform((d) => ({
    escopo: d.escopo,
    periodo: d.periodo,
    metrica: d.metrica,
    valor: d.valor!,
    vigencia_inicio: d.vigencia_inicio,
    vigencia_fim: d.vigencia_fim,
    funcao: d.escopo === "funcao" || d.escopo === "equipe" ? d.funcao ?? null : null,
    equipe_id: d.escopo === "equipe" ? d.equipe_id : null,
    colaborador_id: d.escopo === "individual" ? d.colaborador_id : null,
  }));

export async function criarMeta(_: EstadoMeta, form: FormData): Promise<EstadoMeta> {
  const { supabase } = await exigirGestor();
  const p = metaSchema.safeParse(
    Object.fromEntries(["escopo", "funcao", "equipe_id", "colaborador_id", "periodo", "metrica", "valor", "vigencia_inicio", "vigencia_fim"].map((k) => [k, form.get(k) ?? undefined])),
  );
  if (!p.success) return { erro: p.error.issues[0].message };
  const { error } = await supabase.from("metas").insert(p.data);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/metas");
  revalidatePath("/performance");
  revalidatePath("/");
  return { ok: "Meta criada. Ela já vale nos painéis.", salvoEm: Date.now() };
}

export async function alterarValor(_: EstadoMeta, form: FormData): Promise<EstadoMeta> {
  const { supabase } = await exigirGestor();
  const id = String(form.get("id") ?? "");
  const valor = lerMoeda(String(form.get("valor") ?? ""));
  if (!ehUUID(id)) return { erro: "Meta inválida." };
  if (valor === null || !Number.isFinite(valor) || valor <= 0) return { erro: "Valor precisa ser maior que zero." };
  const { error } = await supabase.from("metas").update({ valor }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/metas");
  revalidatePath("/performance");
  return { ok: "Salvo.", salvoEm: Date.now() };
}

/** Encerra a meta ontem: o histórico até aqui continua usando ela, e daqui pra frente não vale mais */
export async function encerrarMeta(id: string): Promise<EstadoMeta> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(id)) return { erro: "Meta inválida." };
  const ontem = somarDias(hojeISO(), -1);
  const { data: m } = await supabase.from("metas").select("vigencia_inicio").eq("id", id).maybeSingle();
  if (!m) return { erro: "Meta não encontrada." };
  if (m.vigencia_inicio > ontem) {
    const { error } = await supabase.from("metas").delete().eq("id", id);
    if (error) return { erro: mensagemErro(error) };
  } else {
    const { error } = await supabase.from("metas").update({ vigencia_fim: ontem }).eq("id", id);
    if (error) return { erro: mensagemErro(error) };
  }
  revalidatePath("/metas");
  revalidatePath("/performance");
  return { ok: "Meta encerrada.", salvoEm: Date.now() };
}

export async function excluirMeta(id: string): Promise<EstadoMeta> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(id)) return { erro: "Meta inválida." };
  const { error } = await supabase.from("metas").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/metas");
  revalidatePath("/performance");
  return { ok: "Meta excluída.", salvoEm: Date.now() };
}
