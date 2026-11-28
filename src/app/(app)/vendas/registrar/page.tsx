import { ehSdr, ehVendedor } from "@/lib/rotulos";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { diretorio, listarOperacoes, operacoesPorPessoa } from "@/lib/pessoas";
import { ehUUID, hojeISO } from "@/lib/formato";
import { FormVenda } from "./form";

export const metadata = { title: "Registrar venda" };

export default async function RegistrarVendaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const lider = ehLider(perfil);
  const vende = ehVendedor(perfil.funcao);
  if (!lider && !vende) redirect("/vendas");
  const sp = await searchParams;
  const [time, opsPorPessoa, todasOperacoes] = await Promise.all([diretorio(supabase), operacoesPorPessoa(supabase, "closer"), listarOperacoes(supabase)]);
  const vendedores = time.filter((t) => ehVendedor(t.funcao));
  const inicial = lider ? (ehUUID(sp.pessoa) && vendedores.some((v) => v.id === sp.pessoa) ? sp.pessoa! : "") : perfil.id;
  return (
    <>
      <Cabecalho
        titulo="Registrar venda"
        descricao="A venda entra na hora no faturamento do vendedor, na meta dele, no ranking e nos relatórios."
        acoes={<Link href="/vendas" className="botao-secundario">Voltar</Link>}
      />
      <div className="cartao max-w-3xl p-6">
        {vendedores.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhum closer ou vendedor ativo. Cadastre a pessoa em <Link href="/equipe/novo" className="font-semibold underline">Admin</Link> com a função Closer ou SDR/Closer.
          </p>
        ) : (
          <FormVenda
            vendedores={vendedores.map((v) => ({ id: v.id, nome: v.nome, operacoes: opsPorPessoa.get(v.id) ?? [] }))}
            sdrs={time.filter((t) => ehSdr(t.funcao)).map((s) => ({ id: s.id, nome: s.nome }))}
            todasOperacoes={todasOperacoes}
            vendedorFixo={!lider}
            vendedorInicial={inicial}
            hoje={hojeISO()}
          />
        )}
      </div>
    </>
  );
}
