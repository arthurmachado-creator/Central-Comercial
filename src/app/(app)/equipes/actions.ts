"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirGestor } from "@/lib/sessao";
import { mensagemErro } from "@/lib/formato";

const equipeSchema = z.object({
  id: z.string().regex(/^[0-9a-f-]{36}$/i).optional().or(z.literal("").transform(() => undefined)),
  nome: z.string().trim().min(2, "O nome da equipe precisa ter pelo menos 2 letras.").max(80, "Nome muito longo."),
  supervisor_id: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[0-9a-f-]{36}$/i.test(v), "Supervisor inválido."),
  ativo: z.string().optional().transform((v) => v === "on"),
});

function voltar(params: Record<string, string>): never {
  redirect(`/equipes?${new URLSearchParams(params).toString()}`);
}

export async function salvarEquipe(form: FormData) {
  const { supabase } = await exigirGestor();
  const p = equipeSchema.safeParse({
    id: form.get("id") ?? undefined,
    nome: form.get("nome"),
    supervisor_id: form.get("supervisor_id") ?? undefined,
    ativo: form.get("ativo") ?? (form.get("id") ? undefined : "on"),
  });
  if (!p.success) voltar({ erro: p.error.issues[0].message });
  const { id, ...dados } = p.data;
  const { error } = id
    ? await supabase.from("equipes").update(dados).eq("id", id)
    : await supabase.from("equipes").insert(dados);
  if (error) voltar({ erro: mensagemErro(error) });
  revalidatePath("/equipes");
  voltar({ ok: id ? "Equipe atualizada." : "Equipe criada." });
}

export async function excluirEquipe(form: FormData) {
  const { supabase } = await exigirGestor();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) voltar({ erro: "Equipe inválida." });
  const { count } = await supabase.from("colaboradores").select("id", { count: "exact", head: true }).eq("equipe_id", id);
  if ((count ?? 0) > 0) voltar({ erro: "Esta equipe tem colaboradores. Mova-os para outra equipe ou inative a equipe." });
  const { error } = await supabase.from("equipes").delete().eq("id", id);
  if (error) voltar({ erro: mensagemErro(error) });
  revalidatePath("/equipes");
  voltar({ ok: "Equipe excluída." });
}
