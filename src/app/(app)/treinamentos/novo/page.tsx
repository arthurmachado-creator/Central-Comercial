import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { ehDataISO, hojeISO } from "@/lib/formato";
import { pessoasGerenciaveis, pessoasVisiveis } from "@/lib/pessoas";
import { FormTreinamento } from "../form-treinamento";

export const metadata = { title: "Novo treinamento" };

export default async function NovoTreinamentoPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) redirect("/treinamentos");
  const sp = await searchParams;
  const [pessoas, responsaveis] = await Promise.all([pessoasGerenciaveis(supabase, perfil), pessoasVisiveis(supabase)]);
  return (
    <>
      <Cabecalho titulo="Novo treinamento" acoes={<Link href="/treinamentos" className="botao-secundario">Voltar</Link>} />
      <div className="cartao max-w-4xl p-6">
        <FormTreinamento pessoas={pessoas} responsaveis={responsaveis} dataInicial={ehDataISO(sp.data) ? sp.data : hojeISO()} />
      </div>
    </>
  );
}
