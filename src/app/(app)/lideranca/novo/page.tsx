import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { ehUUID } from "@/lib/formato";
import { TIPOS_REGISTRO } from "@/lib/rotulos";
import { pessoasGerenciaveis } from "@/lib/pessoas";
import { FormRegistro } from "../form-registro";

export const metadata = { title: "Novo registro" };

export default async function NovoRegistroPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) redirect("/lideranca");
  const sp = await searchParams;
  const pessoas = (await pessoasGerenciaveis(supabase, perfil)).filter((p) => p.id !== perfil.id);
  const tipo = TIPOS_REGISTRO.some((t) => t[0] === sp.tipo) ? sp.tipo : "feedback";
  return (
    <>
      <Cabecalho titulo="Novo registro" descricao="Fica no histórico da pessoa. Planos de ação e PDI com prazo vencido viram alerta automaticamente." acoes={<Link href="/lideranca" className="botao-secundario">Voltar</Link>} />
      <div className="cartao max-w-4xl p-6">
        <FormRegistro valores={{ colaborador_id: ehUUID(sp.pessoa) ? sp.pessoa : undefined, tipo }} pessoas={pessoas.map((p) => ({ id: p.id, nome: p.nome }))} />
      </div>
    </>
  );
}
