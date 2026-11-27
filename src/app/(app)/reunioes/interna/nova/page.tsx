import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { hojeISO } from "@/lib/formato";
import { FormCompromisso } from "./form";

export const metadata = { title: "Reunião da equipe ou lembrete" };

export default async function NovoCompromissoPage() {
  const { perfil } = await exigirPerfil();
  if (!ehLider(perfil)) redirect("/reunioes");
  return (
    <>
      <Cabecalho
        titulo="Reunião da equipe ou lembrete"
        descricao="Fica na agenda interna. Não entra nos números de reuniões com leads nem nas vendas."
        acoes={<Link href="/reunioes" className="botao-secundario">Voltar</Link>}
      />
      <div className="cartao max-w-3xl p-6">
        <FormCompromisso hoje={hojeISO()} />
      </div>
    </>
  );
}
