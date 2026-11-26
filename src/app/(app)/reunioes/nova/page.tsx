import Link from "next/link";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { diretorio } from "@/lib/pessoas";
import { ehDataISO, hojeISO } from "@/lib/formato";
import { FormReuniao } from "../form-reuniao";

export const metadata = { title: "Agendar reunião" };

export default async function NovaReuniaoPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const [time, { data: clientes }] = await Promise.all([diretorio(supabase), supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome")]);
  return (
    <>
      <Cabecalho titulo="Agendar reunião" descricao="A reunião entra na agenda do SDR e do vendedor e passa a contar nos indicadores." acoes={<Link href="/reunioes" className="botao-secundario">Voltar</Link>} />
      <div className="cartao max-w-4xl p-6">
        <FormReuniao
          valores={{
            data: ehDataISO(sp.data) ? sp.data : hojeISO(),
            sdr_id: perfil.funcao === "sdr" ? perfil.id : null,
            closer_id: perfil.funcao === "closer" || perfil.funcao === "vendedor" ? perfil.id : null,
          }}
          sdrs={time.filter((t) => t.funcao === "sdr")}
          vendedores={time.filter((t) => t.funcao === "closer" || t.funcao === "vendedor")}
          clientes={clientes ?? []}
        />
      </div>
    </>
  );
}
