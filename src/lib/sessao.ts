import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Funcao, Nivel } from "@/lib/rotulos";

export type Perfil = {
  id: string;
  nome_completo: string;
  email: string | null;
  funcao: Funcao;
  nivel_acesso: Nivel;
  equipe_id: string | null;
  admin_sistema: boolean;
};

function idDoToken(token: string | undefined): { id: string } | null {
  if (!token) return null;
  try {
    const carga = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { sub?: string };
    return carga.sub ? { id: carga.sub } : null;
  } catch {
    return null;
  }
}

export const obterSessao = cache(async () => {
  const supabase = await createClient();
  // O middleware já validou o login neste mesmo pedido (getUser, que consulta o servidor de autenticação).
  // Aqui lemos a sessão do cookie, sem outra ida ao Supabase. Isso é seguro porque todo dado vem
  // do banco, que confere a assinatura do token e aplica as regras de acesso (RLS) a cada consulta.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  // Lê só o id (campo "sub") do token, sem tocar em session.user — que gera um aviso a cada página.
  const user = idDoToken(session?.access_token);
  if (!user) return { supabase, user: null, perfil: null as Perfil | null };
  const campos = "id, nome_completo, email, funcao, nivel_acesso, equipe_id";
  let { data, error } = await supabase.from("colaboradores").select(`${campos}, admin_sistema`).eq("user_id", user.id).eq("ativo", true).maybeSingle();
  if (error?.code === "42703") {
    // Banco ainda sem a migração 0008 (coluna admin_sistema): entra normalmente, sem poderes de administrador
    ({ data, error } = await supabase.from("colaboradores").select(campos).eq("user_id", user.id).eq("ativo", true).maybeSingle());
    if (data) data = { ...data, admin_sistema: false };
  }
  return { supabase, user, perfil: (data as Perfil | null) ?? null };
});

/** Para páginas internas: garante login e perfil ativo */
export async function exigirPerfil() {
  const s = await obterSessao();
  if (!s.user) redirect("/login");
  if (!s.perfil) redirect("/sem-acesso");
  return { supabase: s.supabase, user: s.user, perfil: s.perfil };
}

export async function exigirGestor() {
  const s = await exigirPerfil();
  if (s.perfil.nivel_acesso !== "gestor") redirect("/");
  return s;
}

export const ehLider = (p: Perfil) => p.nivel_acesso === "gestor" || p.nivel_acesso === "supervisor";
