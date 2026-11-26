import { exigirGestor } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { salvarCadastro } from "./actions";

export const metadata = { title: "Cadastros" };

type Item = { id: string; nome: string; ativo: boolean };

function Lista({ tabela, titulo, descricao, itens, exemplo }: { tabela: string; titulo: string; descricao: string; itens: Item[]; exemplo: string }) {
  return (
    <section className="cartao p-5">
      <h2 className="font-display text-xl uppercase tracking-wide">{titulo}</h2>
      <p className="mb-4 text-sm text-slate-500">{descricao}</p>
      <form action={salvarCadastro} className="mb-4 flex gap-2">
        <input type="hidden" name="tabela" value={tabela} />
        <label htmlFor={`novo-${tabela}`} className="sr-only">Novo nome</label>
        <input id={`novo-${tabela}`} name="nome" required minLength={2} maxLength={120} placeholder={exemplo} className="campo" />
        <button className="botao-primario shrink-0">Adicionar</button>
      </form>
      {itens.length === 0 ? (
        <p className="text-sm text-slate-500">Nada cadastrado ainda.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {itens.map((i) => (
            <li key={i.id}>
              <form action={salvarCadastro} className="flex flex-wrap items-center gap-2 py-2">
                <input type="hidden" name="tabela" value={tabela} />
                <input type="hidden" name="id" value={i.id} />
                <label htmlFor={`n-${i.id}`} className="sr-only">Nome</label>
                <input id={`n-${i.id}`} name="nome" defaultValue={i.nome} required minLength={2} maxLength={120} className={`campo min-w-[160px] flex-1 ${!i.ativo ? "opacity-50" : ""}`} />
                <label className="flex items-center gap-1.5 text-sm text-slate-600">
                  <input type="checkbox" name="ativo" defaultChecked={i.ativo} className="h-4 w-4 accent-marca-600" /> Ativo
                </label>
                <button className="botao-secundario">Salvar</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function CadastrosPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await exigirGestor();
  const sp = await searchParams;
  const [{ data: clientes }, { data: motivos }] = await Promise.all([
    supabase.from("clientes").select("id, nome, ativo").order("ativo", { ascending: false }).order("nome"),
    supabase.from("motivos_perda").select("id, nome, ativo").order("ativo", { ascending: false }).order("nome"),
  ]);
  return (
    <>
      <Cabecalho titulo="Cadastros" descricao="Listas usadas na prospecção, nas reuniões e nas vendas. Itens desativados somem das opções, mas o histórico fica." />
      {sp.erro && <div className="mb-4"><Aviso tipo="erro">{sp.erro}</Aviso></div>}
      {sp.ok && <div className="mb-4"><Aviso tipo="sucesso">{sp.ok}</Aviso></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Lista tabela="clientes" titulo="Clientes da operação" descricao="Para quem o time prospecta. O SDR lança a prospecção separada por cliente." itens={(clientes ?? []) as Item[]} exemplo="Nome do cliente" />
        <Lista tabela="motivos_perda" titulo="Motivos de perda" descricao="Escolhidos quando uma reunião vira venda perdida." itens={(motivos ?? []) as Item[]} exemplo="Ex.: Preço" />
      </div>
    </>
  );
}
