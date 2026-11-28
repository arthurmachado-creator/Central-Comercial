import type { SupabaseClient } from "@supabase/supabase-js";
import type { Perfil } from "@/lib/sessao";
import type { Funcao } from "@/lib/rotulos";

export type Pessoa = { id: string; nome: string; funcao: Funcao; equipe_id: string | null; equipe: string | null };

/** Colaboradores ativos que o usuário pode gerir (supervisor não gere a si mesmo; o RLS já limita à equipe) */
export async function pessoasGerenciaveis(supabase: SupabaseClient, perfil: Perfil): Promise<Pessoa[]> {
  let q = supabase.from("colaboradores").select("id, nome_completo, funcao, equipe_id, equipe:equipe_id(nome)").eq("ativo", true).order("nome_completo");
  if (perfil.nivel_acesso !== "gestor") q = q.neq("id", perfil.id);
  const { data } = await q;
  return ((data ?? []) as unknown as { id: string; nome_completo: string; funcao: Funcao; equipe_id: string | null; equipe: { nome: string } | null }[]).map((c) => ({
    id: c.id,
    nome: c.nome_completo,
    funcao: c.funcao,
    equipe_id: c.equipe_id,
    equipe: c.equipe?.nome ?? null,
  }));
}

/** Diretório do time (nome e função de todos os ativos), disponível para qualquer usuário logado */
export async function diretorio(supabase: SupabaseClient): Promise<{ id: string; nome: string; funcao: Funcao }[]> {
  const { data } = await supabase.rpc("diretorio_time");
  return (data ?? []) as { id: string; nome: string; funcao: Funcao }[];
}

/** Todos os colaboradores ativos visíveis (para escolher responsável) */
export async function pessoasVisiveis(supabase: SupabaseClient): Promise<{ id: string; nome: string }[]> {
  const { data } = await supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).order("nome_completo");
  return (data ?? []).map((c) => ({ id: c.id, nome: c.nome_completo }));
}

/** Operações já usadas nos cadastros (para sugerir no campo Operação) */
export async function listarOperacoes(supabase: SupabaseClient): Promise<string[]> {
  let { data, error } = await supabase.from("colaboradores").select("operacao, operacoes");
  if (error?.code === "42703") ({ data, error } = await supabase.from("colaboradores").select("operacao"));
  if (error) return [];
  // Sem repetir a mesma operação escrita com maiúsculas/acentos diferentes
  const unicas = new Map<string, string>();
  ((data ?? []) as { operacao?: string | null; operacoes?: string[] | null }[])
    .flatMap(operacoesDe)
    .forEach((o) => { if (!unicas.has(semAcento(o))) unicas.set(semAcento(o), o); });
  return [...unicas.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Operações de cada pessoa visível ao usuário (id → lista) */
export async function operacoesPorPessoa(supabase: SupabaseClient, papel?: "sdr" | "closer"): Promise<Map<string, string[]>> {
  // Inside Sales prospecta e fecha: vale tanto para "sdr" quanto para "closer"
  const serve = (p: string | undefined) => !papel || !p || p === papel || p === "inside_sales";
  type Linha = { id: string; operacao?: string | null; operacoes?: string[] | null; papeis_operacao?: Record<string, string> | null };
  let r = await supabase.from("colaboradores").select("id, operacao, operacoes, papeis_operacao").eq("ativo", true);
  if (r.error?.code === "42703") r = (await supabase.from("colaboradores").select("id, operacao, operacoes").eq("ativo", true)) as unknown as typeof r;
  if (r.error?.code === "42703") r = (await supabase.from("colaboradores").select("id, operacao").eq("ativo", true)) as unknown as typeof r;
  if (r.error) return new Map();
  // Com papel pedido (ex.: closer), só as operações em que a pessoa tem esse papel (ou ainda sem papel marcado)
  return new Map(((r.data ?? []) as Linha[]).map((c) => [c.id, operacoesDe(c).filter((o) => serve(c.papeis_operacao?.[o]))]));
}

export const ROTULO_PAPEL: Record<string, string> = { sdr: "SDR", closer: "Closer", inside_sales: "Inside Sales" };

/** Operações de uma pessoa (a lista nova, ou o campo antigo de uma só) */
export function operacoesDe(c: { operacao?: string | null; operacoes?: string[] | null }): string[] {
  const lista = c.operacoes?.length ? c.operacoes : c.operacao ? [c.operacao] : [];
  return lista.map((o) => o.trim()).filter(Boolean);
}

/** Para comparar textos sem ligar para maiúsculas e acentos */
export function semAcento(s: string): string {
  return s.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}
