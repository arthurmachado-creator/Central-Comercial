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
  const { data, error } = await supabase.from("colaboradores").select("operacao").not("operacao", "is", null);
  if (error) return [];
  return [...new Set(((data ?? []) as { operacao: string }[]).map((o) => o.operacao.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
