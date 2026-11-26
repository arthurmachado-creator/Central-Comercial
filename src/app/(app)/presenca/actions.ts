"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil, exigirGestor, ehLider } from "@/lib/sessao";
import { ehUUID, mensagemErro } from "@/lib/formato";

export type EstadoPresenca = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const STATUS = ["presente", "ausente", "atrasado", "justificada", "folga"] as const;
const hora = z
  .string()
  .optional()
  .transform((v) => (v ? v.slice(0, 5) : null))
  .refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Horário inválido.");
const texto = (max: number) => z.string().trim().max(max, `Texto muito longo (máximo ${max} caracteres).`).optional().transform((v) => (v ? v : null));

const presencaSchema = z
  .object({
    colaborador_id: z.string().refine(ehUUID, "Colaborador inválido."),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
    status: z.enum(STATUS, { errorMap: () => ({ message: "Escolha o status da presença." }) }),
    hora_entrada: hora,
    hora_saida: hora,
    justificativa: texto(300),
    observacoes_gestor: texto(500),
  })
  .superRefine((d, ctx) => {
    if (d.status === "justificada" && !d.justificativa)
      ctx.addIssue({ code: "custom", message: "Falta justificada precisa da justificativa." });
    if (d.hora_entrada && d.hora_saida && d.hora_saida <= d.hora_entrada)
      ctx.addIssue({ code: "custom", message: "A saída precisa ser depois da entrada." });
  })
  .transform((d) =>
    ["ausente", "justificada", "folga"].includes(d.status) ? { ...d, hora_entrada: null, hora_saida: null } : d,
  );

export async function salvarPresenca(_: EstadoPresenca, form: FormData): Promise<EstadoPresenca> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor registram presença." };
  const p = presencaSchema.safeParse({
    colaborador_id: form.get("colaborador_id"),
    data: form.get("data"),
    status: form.get("status") ?? undefined,
    hora_entrada: form.get("hora_entrada") ?? undefined,
    hora_saida: form.get("hora_saida") ?? undefined,
    justificativa: form.get("justificativa") ?? undefined,
    observacoes_gestor: form.get("observacoes_gestor") ?? undefined,
  });
  if (!p.success) return { erro: p.error.issues[0].message };

  const { data, error } = await supabase
    .from("presencas")
    .upsert(p.data, { onConflict: "colaborador_id,data" })
    .select("status")
    .single();
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/presenca");
  revalidatePath("/");
  const virouAtraso = p.data.status === "presente" && data.status === "atrasado";
  return { ok: virouAtraso ? "Salvo como atrasado (entrada depois do horário + tolerância)." : "Salvo.", salvoEm: Date.now() };
}

export async function removerPresenca(colaboradorId: string, data: string): Promise<EstadoPresenca> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil) || !ehUUID(colaboradorId) || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: "Ação inválida." };
  const { error } = await supabase.from("presencas").delete().eq("colaborador_id", colaboradorId).eq("data", data);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/presenca");
  revalidatePath("/");
  return { ok: "Registro removido.", salvoEm: Date.now() };
}

/** Marca como presente quem ainda não tem registro no dia (não altera quem já foi marcado) */
export async function marcarPresentes(form: FormData) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return;
  const data = String(form.get("data") ?? "");
  const ids = form.getAll("ids").map(String).filter(ehUUID);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || ids.length === 0) return;
  await supabase
    .from("presencas")
    .upsert(ids.map((colaborador_id) => ({ colaborador_id, data, status: "presente" })), { onConflict: "colaborador_id,data", ignoreDuplicates: true });
  revalidatePath("/presenca");
  revalidatePath("/");
}

const configSchema = z.object({
  hora_entrada: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário de entrada inválido."),
  tolerancia_minutos: z.coerce.number().int("Tolerância em minutos inteiros.").min(0, "Tolerância mínima: 0.").max(120, "Tolerância máxima: 120 minutos."),
});

export async function salvarExpediente(_: EstadoPresenca, form: FormData): Promise<EstadoPresenca> {
  const { supabase } = await exigirGestor();
  const p = configSchema.safeParse({ hora_entrada: String(form.get("hora_entrada") ?? "").slice(0, 5), tolerancia_minutos: form.get("tolerancia_minutos") });
  if (!p.success) return { erro: p.error.issues[0].message };
  const { error } = await supabase.from("configuracoes").update(p.data).eq("id", 1);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/presenca");
  return { ok: "Expediente atualizado.", salvoEm: Date.now() };
}
