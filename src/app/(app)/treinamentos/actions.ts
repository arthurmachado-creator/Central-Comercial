"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, exigirGestor, ehLider } from "@/lib/sessao";
import { ehUUID, mensagemErro, timestampBR } from "@/lib/formato";

export type EstadoTreino = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const opcional = (max: number) => z.string().trim().max(max, `Texto muito longo (máximo ${max}).`).optional().transform((v) => (v ? v : null));

const treinoSchema = z
  .object({
    id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Treinamento inválido."),
    nome: z.string().trim().min(3, "Dê um nome ao treinamento (mínimo 3 letras).").max(120, "Nome muito longo."),
    tema: opcional(120),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
    hora_inicio: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Escolha o horário de início."),
    hora_fim: z.string().optional().transform((v) => (v ? v.slice(0, 5) : null)).refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Horário de término inválido."),
    responsavel_id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Responsável inválido."),
    responsavel_nome: opcional(120),
    status: z.enum(["planejado", "realizado", "cancelado"]).default("planejado"),
    observacoes: opcional(1000),
  })
  .superRefine((d, ctx) => {
    if (d.hora_fim && d.hora_fim <= d.hora_inicio) ctx.addIssue({ code: "custom", message: "O término precisa ser depois do início." });
    if (!d.responsavel_id && !d.responsavel_nome) ctx.addIssue({ code: "custom", message: "Informe quem vai conduzir o treinamento." });
  });

export async function salvarTreinamento(_: EstadoTreino, form: FormData): Promise<EstadoTreino> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor organizam treinamentos." };
  const p = treinoSchema.safeParse({
    id: form.get("id") ?? undefined,
    nome: form.get("nome"),
    tema: form.get("tema") ?? undefined,
    data: form.get("data"),
    hora_inicio: String(form.get("hora_inicio") ?? "").slice(0, 5),
    hora_fim: form.get("hora_fim") ?? undefined,
    responsavel_id: form.get("responsavel_id") ?? undefined,
    responsavel_nome: form.get("responsavel_nome") ?? undefined,
    status: form.get("status") ?? undefined,
    observacoes: form.get("observacoes") ?? undefined,
  });
  if (!p.success) return { erro: p.error.issues[0].message };
  const { id, data, hora_inicio, hora_fim, ...resto } = p.data;
  const registro = { ...resto, inicio: timestampBR(data, hora_inicio), fim: hora_fim ? timestampBR(data, hora_fim) : null };

  if (id) {
    const { error } = await supabase.from("treinamentos").update(registro).eq("id", id);
    if (error) return { erro: mensagemErro(error) };
    revalidatePath("/treinamentos");
    revalidatePath(`/treinamentos/${id}`);
    return { ok: "Treinamento atualizado.", salvoEm: Date.now() };
  }

  const participantes = form.getAll("participantes").map(String).filter(ehUUID);
  if (participantes.length === 0) return { erro: "Escolha pelo menos um participante obrigatório." };
  const { data: novo, error } = await supabase.from("treinamentos").insert(registro).select("id").single();
  if (error) return { erro: mensagemErro(error) };
  const { error: e2 } = await supabase
    .from("treinamento_participantes")
    .insert(participantes.map((colaborador_id) => ({ treinamento_id: novo.id, colaborador_id, obrigatorio: true })));
  revalidatePath("/treinamentos");
  redirect(`/treinamentos/${novo.id}?${e2 ? "aviso=participantes" : "criado=1"}`);
}

const participanteSchema = z
  .object({
    treinamento_id: z.string().refine(ehUUID),
    colaborador_id: z.string().refine(ehUUID),
    presenca: z.enum(["pendente", "presente", "ausente", "justificado"], { errorMap: () => ({ message: "Escolha a presença." }) }),
    nota: z
      .string()
      .optional()
      .transform((v) => (v ? Number(v.replace(",", ".")) : null))
      .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 10), "A nota vai de 0 a 10."),
    aproveitamento: z.enum(["insuficiente", "regular", "bom", "excelente"]).optional().or(z.literal("").transform(() => undefined)).transform((v) => v ?? null),
    observacoes: opcional(500),
    obrigatorio: z.string().optional().transform((v) => v === "on"),
  })
  .superRefine((d, ctx) => {
    if (d.presenca !== "presente" && (d.nota !== null || d.aproveitamento !== null))
      ctx.addIssue({ code: "custom", message: "Nota e aproveitamento só para quem participou. Marque como presente ou limpe a avaliação." });
  });

export async function salvarParticipante(_: EstadoTreino, form: FormData): Promise<EstadoTreino> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Sem permissão." };
  const p = participanteSchema.safeParse(Object.fromEntries(["treinamento_id", "colaborador_id", "presenca", "nota", "aproveitamento", "observacoes", "obrigatorio"].map((k) => [k, form.get(k) ?? undefined])));
  if (!p.success) return { erro: p.error.issues[0].message };
  const { treinamento_id, colaborador_id, ...dados } = p.data;
  const { data, error } = await supabase
    .from("treinamento_participantes")
    .update(dados)
    .eq("treinamento_id", treinamento_id)
    .eq("colaborador_id", colaborador_id)
    .select("colaborador_id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não tem permissão para avaliar esta pessoa." };
  revalidatePath(`/treinamentos/${treinamento_id}`);
  revalidatePath("/treinamentos");
  return { ok: "Salvo.", salvoEm: Date.now() };
}

export async function adicionarParticipantes(form: FormData) {
  const { supabase, perfil } = await exigirPerfil();
  const id = String(form.get("treinamento_id") ?? "");
  if (!ehLider(perfil) || !ehUUID(id)) return;
  const ids = form.getAll("participantes").map(String).filter(ehUUID);
  if (ids.length)
    await supabase
      .from("treinamento_participantes")
      .upsert(ids.map((colaborador_id) => ({ treinamento_id: id, colaborador_id })), { onConflict: "treinamento_id,colaborador_id", ignoreDuplicates: true });
  revalidatePath(`/treinamentos/${id}`);
}

export async function removerParticipante(treinamentoId: string, colaboradorId: string): Promise<EstadoTreino> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil) || !ehUUID(treinamentoId) || !ehUUID(colaboradorId)) return { erro: "Ação inválida." };
  const { error } = await supabase.from("treinamento_participantes").delete().eq("treinamento_id", treinamentoId).eq("colaborador_id", colaboradorId);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath(`/treinamentos/${treinamentoId}`);
  return { ok: "Removido.", salvoEm: Date.now() };
}

/** Marca o treinamento como realizado e, opcionalmente, todos os pendentes como presentes */
export async function concluirTreinamento(form: FormData) {
  const { supabase, perfil } = await exigirPerfil();
  const id = String(form.get("id") ?? "");
  if (!ehLider(perfil) || !ehUUID(id)) return;
  await supabase.from("treinamentos").update({ status: "realizado" }).eq("id", id);
  if (form.get("todos_presentes") === "on")
    await supabase.from("treinamento_participantes").update({ presenca: "presente" }).eq("treinamento_id", id).eq("presenca", "pendente");
  revalidatePath(`/treinamentos/${id}`);
  revalidatePath("/treinamentos");
}

export async function excluirTreinamento(id: string): Promise<EstadoTreino> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(id)) return { erro: "Treinamento inválido." };
  const { error } = await supabase.from("treinamentos").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/treinamentos");
  redirect("/treinamentos?excluido=1");
}
