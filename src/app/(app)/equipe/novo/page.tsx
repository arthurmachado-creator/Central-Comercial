import Link from "next/link";
import { exigirGestor } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { FormColaborador } from "../form-colaborador";

export const metadata = { title: "Novo colaborador" };

export default async function NovoColaboradorPage() {
  const { supabase } = await exigirGestor();
  const [{ data: equipes }, { data: supervisores }] = await Promise.all([
    supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).in("nivel_acesso", ["gestor", "supervisor"]).order("nome_completo"),
  ]);
  return (
    <>
      <Cabecalho titulo="Novo colaborador" acoes={<Link href="/equipe" className="botao-secundario">Voltar</Link>} />
      <div className="cartao max-w-3xl p-6">
        <FormColaborador equipes={equipes ?? []} supervisores={supervisores ?? []} />
      </div>
    </>
  );
}
