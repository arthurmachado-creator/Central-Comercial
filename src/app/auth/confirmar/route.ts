import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Recebe o link do e-mail do Supabase (redefinição de senha) e abre a sessão.
 * Aceita os dois formatos de link:
 *  - ?code=…               (padrão do Supabase; funciona no mesmo navegador em que o pedido foi feito)
 *  - ?token_hash=…&type=…  (modelo de e-mail ajustado; funciona em qualquer aparelho)
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;
  const proximoBruto = url.searchParams.get("proximo") ?? "/nova-senha";
  // Só aceita destinos internos (evita usar o link para mandar a pessoa a outro site)
  const proximo = proximoBruto.startsWith("/") && !proximoBruto.startsWith("//") ? proximoBruto : "/nova-senha";

  const supabase = await createClient();
  let erro: string | null = null;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) erro = error.code ?? error.message;
  } else if (tokenHash && tipo) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
    if (error) erro = error.code ?? error.message;
  } else {
    erro = "link_incompleto";
  }

  const destino = url.clone();
  destino.search = "";
  if (erro) {
    console.error("[auth/confirmar] link inválido:", erro);
    destino.pathname = "/esqueci-senha";
    destino.searchParams.set("erro", "link");
  } else {
    destino.pathname = proximo;
  }
  return NextResponse.redirect(destino);
}
