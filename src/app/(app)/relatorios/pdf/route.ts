import { obterSessao } from "@/lib/sessao";
import { lerFiltro, montarRelatorio } from "@/lib/relatorio";
import { relatorioPdf } from "@/lib/exportar-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { supabase, perfil } = await obterSessao();
  if (!perfil) return new Response("Faça login para baixar o relatório.", { status: 401 });
  const filtro = lerFiltro(new URL(request.url).searchParams);
  const rel = await montarRelatorio(supabase, filtro);
  const arquivo = await relatorioPdf(rel);
  const nome = `relatorio-${filtro.periodo}-${rel.inicio}${rel.equipeNome ? "-" + rel.equipeNome.toLowerCase().replace(/[^a-z0-9]+/g, "-") : ""}.pdf`;
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
