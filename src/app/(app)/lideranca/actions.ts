"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, exigirGestor, ehLider } from "@/lib/sessao";
import { ehUUID, mensagemErro } from "@/lib/formato";

export type EstadoLider = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const TIPOS = ["feedback", "reconhecimento", "ponto_melhoria", "advertencia", "plano_acao", "pdi"] as const;
const STATUS = ["aberto", "em_andamento", "concluido", "cancelado"] as const;

const registroSchema = z
  .object({
    id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Registro inválido."),
    colaborador_id: z.string().refine(ehUUID, "Escolha o colaborador."),
    tipo: z.enum(TIPOS, { errorMap: () => ({ message: "Escolha o tipo de registro." }) }),
    titulo: z.string().trim().min(3, "Dê um título (mínimo 3 letras).").max(160, "Título muito longo."),
    descricao: z.string().trim().max(4000, "Texto muito longo.").optional().transform((v) => (v ? v : null)),
    prazo: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Prazo inválido."),
    status: z.enum(STATUS).optional(),
    visivel_colaborador: z.string().optional().transform((v) => v === "on"),
  })
  .superRefine((d, ctx) => {
    if ((d.tipo === "plano_acao" || d.tipo === "pdi") && !d.prazo) ctx.addIssue({ code: "custom", message: "Plano de ação e PDI precisam de prazo de acompanhamento." });
  });

function revalidar(id?: string, colaborador?: string) {
  revalidatePath("/lideranca");
  if (id) revalidatePath(`/lideranca/${id}`);
  if (colaborador) revalidatePath(`/equipe/${colaborador}`);
  revalidatePath("/alertas");
  revalidatePath("/");
}

export async function salvarRegistro(_: EstadoLider, form: FormData): Promise<EstadoLider> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor fazem registros de acompanhamento." };
  const p = registroSchema.safeParse(
    Object.fromEntries(["id", "colaborador_id", "tipo", "titulo", "descricao", "prazo", "status", "visivel_colaborador"].map((k) => [k, form.get(k) ?? undefined])),
  );
  if (!p.success) return { erro: p.error.issues[0].message };
  const { id, status, ...dados } = p.data;
  if (id) {
    const { data, error } = await supabase.from("registros_lider").update({ ...dados, ...(status ? { status } : {}) }).eq("id", id).select("id");
    if (error) return { erro: mensagemErro(error) };
    if (!data?.length) return { erro: "Você não tem permissão para editar este registro." };
    revalidar(id, dados.colaborador_id);
    return { ok: "Registro atualizado.", salvoEm: Date.now() };
  }
  const { data, error } = await supabase.from("registros_lider").insert(dados).select("id").single();
  if (error) return { erro: mensagemErro(error) };
  revalidar(undefined, dados.colaborador_id);
  redirect(`/lideranca/${data.id}?criado=1`);
}

const acompSchema = z.object({
  registro_id: z.string().refine(ehUUID, "Registro inválido."),
  nota: z.string().trim().min(3, "Escreva o acompanhamento (mínimo 3 letras).").max(2000, "Texto muito longo."),
  status_novo: z.enum(STATUS).optional().or(z.literal("").transform(() => undefined)),
});

export async function adicionarAcompanhamento(_: EstadoLider, form: FormData): Promise<EstadoLider> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor registram acompanhamento." };
  const p = acompSchema.safeParse({ registro_id: form.get("registro_id"), nota: form.get("nota"), status_novo: form.get("status_novo") ?? undefined });
  if (!p.success) return { erro: p.error.issues[0].message };
  const { error } = await supabase.from("registros_lider_historico").insert({ ...p.data, status_novo: p.data.status_novo ?? null });
  if (error) return { erro: mensagemErro(error) };
  revalidar(p.data.registro_id);
  return { ok: "Acompanhamento registrado.", salvoEm: Date.now() };
}

export async function excluirRegistro(id: string): Promise<EstadoLider> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(id)) return { erro: "Registro inválido." };
  const { error } = await supabase.from("registros_lider").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  redirect("/lideranca?excluido=1");
}
