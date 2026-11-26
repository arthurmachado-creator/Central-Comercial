import { obterSessao } from "@/lib/sessao";
import { lerFiltro, montarRelatorio } from "@/lib/relatorio";
import { relatorioExcel } from "@/lib/exportar-excel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { supabase, perfil } = await obterSessao();
  if (!perfil) return new Response("Faça login para baixar o relatório.", { status: 401 });
  const filtro = lerFiltro(new URL(request.url).searchParams);
  const rel = await montarRelatorio(supabase, filtro);
  const arquivo = await relatorioExcel(rel);
  const nome = `relatorio-${filtro.periodo}-${rel.inicio}${rel.equipeNome ? "-" + rel.equipeNome.toLowerCase().replace(/[^a-z0-9]+/g, "-") : ""}.xlsx`;
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
