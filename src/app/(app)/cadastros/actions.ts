"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirGestor } from "@/lib/sessao";
import { ehUUID, mensagemErro } from "@/lib/formato";

const TABELAS = { clientes: "Cliente", motivos_perda: "Motivo" } as const;
type Tabela = keyof typeof TABELAS;

function voltar(params: Record<string, string>): never {
  redirect(`/cadastros?${new URLSearchParams(params).toString()}`);
}

const schema = z.object({
  tabela: z.enum(["clientes", "motivos_perda"]),
  id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Registro inválido."),
  nome: z.string().trim().min(2, "O nome precisa ter pelo menos 2 letras.").max(120, "Nome muito longo."),
  ativo: z.string().optional(),
});

export async function salvarCadastro(form: FormData) {
  const { supabase } = await exigirGestor();
  const p = schema.safeParse({ tabela: form.get("tabela"), id: form.get("id") ?? undefined, nome: form.get("nome"), ativo: form.get("ativo") ?? undefined });
  if (!p.success) voltar({ erro: p.error.issues[0].message });
  const { tabela, id, nome } = p.data;
  const ativo = id ? p.data.ativo === "on" : true;
  const { error } = id
    ? await supabase.from(tabela).update({ nome, ativo }).eq("id", id)
    : await supabase.from(tabela).insert({ nome });
  if (error) voltar({ erro: error.code === "23505" ? `Já existe um ${TABELAS[tabela as Tabela].toLowerCase()} com este nome.` : mensagemErro(error) });
  revalidatePath("/cadastros");
  voltar({ ok: `${TABELAS[tabela as Tabela]} ${id ? "atualizado" : "cadastrado"}.` });
}
