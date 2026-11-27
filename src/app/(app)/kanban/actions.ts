"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehDataISO, ehUUID, mensagemErro, somarDias } from "@/lib/formato";

export type StatusKanban = "a_cumprir" | "andamento" | "cumprido" | "nao_cumprido";
const STATUS: StatusKanban[] = ["a_cumprir", "andamento", "cumprido", "nao_cumprido"];
export type EstadoKanban = { erro?: string; ok?: string } | undefined;

const schema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  titulo: z.string().trim().min(2, "Escreva a meta (ex.: 120 prospecções no cliente Alfa).").max(120, "Meta muito longa (até 120 caracteres)."),
  descricao: z.string().trim().max(1000, "Detalhe muito longo.").optional().transform((v) => (v ? v : null)),
  responsavel_id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Responsável inválido."),
});

export async function criarCartao(_: EstadoKanban, form: FormData): Promise<EstadoKanban> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor criam metas no Kanban." };
  const p = schema.safeParse(Object.fromEntries(["data", "titulo", "descricao", "responsavel_id"].map((k) => [k, (form.get(k) as string | null) ?? undefined])));
  if (!p.success) return { erro: p.error.issues[0].message };
  const { count } = await supabase.from("kanban_cartoes").select("id", { count: "exact", head: true }).eq("data", p.data.data).eq("status", "a_cumprir");
  const { error } = await supabase.from("kanban_cartoes").insert({ ...p.data, status: "a_cumprir", ordem: (count ?? 0) + 1 });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/kanban");
  return { ok: "Meta criada." };
}

export async function moverCartao(id: string, status: StatusKanban): Promise<{ erro?: string }> {
  const { supabase } = await exigirPerfil();
  if (!ehUUID(id) || !STATUS.includes(status)) return { erro: "Movimento inválido." };
  const { data, error } = await supabase.from("kanban_cartoes").update({ status, ordem: Date.now() % 2147483647 }).eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode mover este cartão." };
  revalidatePath("/kanban");
  return {};
}

export async function excluirCartao(id: string): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor excluem cartões." };
  if (!ehUUID(id)) return { erro: "Cartão inválido." };
  const { data, error } = await supabase.from("kanban_cartoes").delete().eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode excluir este cartão." };
  revalidatePath("/kanban");
  return {};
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

/**
 * Traz para o dia o que ficou pendente no dia útil anterior:
 * lá, o cartão passa para "Não cumprido"; aqui, entra uma cópia em "A cumprir".
 */
export async function trazerPendentes(data: string): Promise<{ erro?: string; ok?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor trazem pendências." };
  if (!ehDataISO(data)) return { erro: "Data inválida." };
  const anterior = diaUtilAnterior(data);
  const { data: pend, error } = await supabase
    .from("kanban_cartoes")
    .select("id, titulo, descricao, responsavel_id")
    .eq("data", anterior)
    .in("status", ["a_cumprir", "andamento"]);
  if (error) return { erro: mensagemErro(error) };
  if (!pend?.length) return { ok: "Nada ficou pendente no dia anterior." };
  const { error: e1 } = await supabase.from("kanban_cartoes").insert(
    pend.map((c, i) => ({ data, titulo: c.titulo, descricao: c.descricao, responsavel_id: c.responsavel_id, status: "a_cumprir", ordem: i + 1 })),
  );
  if (e1) return { erro: mensagemErro(e1) };
  const { error: e2 } = await supabase.from("kanban_cartoes").update({ status: "nao_cumprido" }).in("id", pend.map((c) => c.id));
  if (e2) return { erro: mensagemErro(e2) };
  revalidatePath("/kanban");
  return { ok: `${pend.length} ${pend.length === 1 ? "meta trazida" : "metas trazidas"} do dia anterior (lá ficaram como não cumpridas).` };
}
