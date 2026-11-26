"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirGestor } from "@/lib/sessao";
import { FUNCOES, NIVEIS } from "@/lib/rotulos";
import { mensagemErro } from "@/lib/formato";

export type EstadoForm = { erro?: string; ok?: string; campos?: Record<string, string> } | undefined;

const uuidOuNulo = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[0-9a-f-]{36}$/i.test(v), "Seleção inválida.");

const colaboradorSchema = z.object({
  id: uuidOuNulo,
  nome_completo: z.string().trim().min(3, "Informe o nome completo (mínimo 3 letras).").max(120, "Nome muito longo."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "E-mail inválido."),
  telefone: z.string().trim().max(30, "Telefone muito longo.").optional().transform((v) => (v ? v : null)),
  cargo: z.string().trim().max(80, "Cargo muito longo.").optional().transform((v) => (v ? v : null)),
  funcao: z.enum(FUNCOES, { errorMap: () => ({ message: "Escolha a função." }) }),
  nivel_acesso: z.enum(NIVEIS, { errorMap: () => ({ message: "Escolha o nível de acesso." }) }),
  data_admissao: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data de admissão inválida."),
  equipe_id: uuidOuNulo,
  supervisor_id: uuidOuNulo,
  ativo: z.string().optional().transform((v) => v === "on"),
});

export async function salvarColaborador(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirGestor();
  const bruto = Object.fromEntries(
    ["id", "nome_completo", "email", "telefone", "cargo", "funcao", "nivel_acesso", "data_admissao", "equipe_id", "supervisor_id", "ativo"].map((k) => [
      k,
      (form.get(k) as string | null) ?? undefined,
    ]),
  );
  const campos = Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, v ?? ""])) as Record<string, string>;
  const p = colaboradorSchema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message, campos };

  const { id, ...dados } = p.data;
  if (dados.nivel_acesso !== "colaborador" && !dados.email)
    return { erro: "Gestores e supervisores precisam de e-mail para entrar no sistema.", campos };
  if (id && dados.supervisor_id === id) return { erro: "A pessoa não pode ser supervisora de si mesma.", campos };

  if (id) {
    const { error } = await supabase.from("colaboradores").update(dados).eq("id", id);
    if (error) return { erro: mensagemErro(error), campos };
    revalidatePath("/equipe");
    revalidatePath(`/equipe/${id}`);
    return { ok: "Alterações salvas." };
  }
  const { data, error } = await supabase.from("colaboradores").insert(dados).select("id").single();
  if (error) return { erro: mensagemErro(error), campos };
  revalidatePath("/equipe");
  redirect(`/equipe/${data.id}?criado=1`);
}

export async function alternarAtivo(id: string, ativo: boolean): Promise<EstadoForm> {
  const { supabase } = await exigirGestor();
  const { error } = await supabase.from("colaboradores").update({ ativo }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/equipe");
  revalidatePath(`/equipe/${id}`);
  return { ok: ativo ? "Colaborador reativado." : "Colaborador inativado. O histórico foi mantido." };
}

/** Exclui só quem não tem histórico. Quem já tem registros deve ser inativado, para não perder indicadores. */
export async function excluirColaborador(id: string): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirGestor();
  if (id === perfil.id) return { erro: "Você não pode excluir o próprio cadastro." };

  const tabelas: [string, string][] = [
    ["presencas", "colaborador_id"],
    ["atividades_diarias", "colaborador_id"],
    ["treinamento_participantes", "colaborador_id"],
    ["registros_lider", "colaborador_id"],
    ["reunioes", "sdr_id"],
    ["reunioes", "closer_id"],
  ];
  for (const [t, c] of tabelas) {
    const { count } = await supabase.from(t).select("*", { count: "exact", head: true }).eq(c, id);
    if ((count ?? 0) > 0) return { erro: "Este colaborador já tem histórico (presença, atividades, reuniões ou registros). Inative em vez de excluir." };
  }
  const { error } = await supabase.from("colaboradores").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/equipe");
  redirect("/equipe?excluido=1");
}
