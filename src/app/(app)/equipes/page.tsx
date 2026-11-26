import { redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { salvarEquipe, excluirEquipe } from "./actions";

export const metadata = { title: "Equipes" };

type Equipe = { id: string; nome: string; supervisor_id: string | null; ativo: boolean };

export default async function EquipesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.nivel_acesso === "colaborador") redirect("/");
  const sp = await searchParams;
  const gestor = perfil.nivel_acesso === "gestor";

  const [{ data: equipes }, { data: lideres }, { data: membros }] = await Promise.all([
    supabase.from("equipes").select("id, nome, supervisor_id, ativo").order("nome"),
    supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).in("nivel_acesso", ["gestor", "supervisor"]).order("nome_completo"),
    supabase.from("colaboradores").select("equipe_id").eq("ativo", true),
  ]);
  const contagem = new Map<string, number>();
  (membros ?? []).forEach((m) => m.equipe_id && contagem.set(m.equipe_id, (contagem.get(m.equipe_id) ?? 0) + 1));
  const nomeLider = new Map((lideres ?? []).map((l) => [l.id, l.nome_completo]));

  return (
    <>
      <Cabecalho titulo="Equipes" descricao="O supervisor da equipe enxerga e gerencia as pessoas dela." />
      {sp.erro && <div className="mb-4"><Aviso tipo="erro">{sp.erro}</Aviso></div>}
      {sp.ok && <div className="mb-4"><Aviso tipo="sucesso">{sp.ok}</Aviso></div>}

      {gestor && (
        <form action={salvarEquipe} className="cartao mb-6 grid gap-3 p-4 sm:grid-cols-[2fr_2fr_auto]">
          <div>
            <label htmlFor="nova-nome" className="rotulo">Nova equipe</label>
            <input id="nova-nome" name="nome" required minLength={2} maxLength={80} className="campo" placeholder="Ex.: SDRs Cliente A" />
          </div>
          <div>
            <label htmlFor="nova-sup" className="rotulo">Supervisor</label>
            <select id="nova-sup" name="supervisor_id" className="campo" defaultValue="">
              <option value="">Nenhum</option>
              {(lideres ?? []).map((l) => <option key={l.id} value={l.id}>{l.nome_completo}</option>)}
            </select>
          </div>
          <div className="flex items-end"><button className="botao-primario w-full">Criar equipe</button></div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {((equipes ?? []) as Equipe[]).map((e) => (
          <div key={e.id} className="cartao p-5">
            {gestor ? (
              <form action={salvarEquipe} className="flex flex-col gap-3">
                <input type="hidden" name="id" value={e.id} />
                <div>
                  <label htmlFor={`nome-${e.id}`} className="rotulo">Nome</label>
                  <input id={`nome-${e.id}`} name="nome" defaultValue={e.nome} required minLength={2} maxLength={80} className="campo" />
                </div>
                <div>
                  <label htmlFor={`sup-${e.id}`} className="rotulo">Supervisor</label>
                  <select id={`sup-${e.id}`} name="supervisor_id" defaultValue={e.supervisor_id ?? ""} className="campo">
                    <option value="">Nenhum</option>
                    {(lideres ?? []).map((l) => <option key={l.id} value={l.id}>{l.nome_completo}</option>)}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="ativo" defaultChecked={e.ativo} className="h-4 w-4 accent-marca-600" /> Equipe ativa
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-500">{contagem.get(e.id) ?? 0} colaborador(es) ativo(s)</span>
                  <button className="botao-secundario">Salvar</button>
                </div>
              </form>
            ) : (
              <>
                <p className="font-bold">{e.nome}</p>
                <p className="text-sm text-slate-500">Supervisor: {e.supervisor_id ? nomeLider.get(e.supervisor_id) ?? "—" : "—"}</p>
                <p className="text-sm text-slate-500">{contagem.get(e.id) ?? 0} colaborador(es) ativo(s)</p>
              </>
            )}
            {gestor && (contagem.get(e.id) ?? 0) === 0 && (
              <form action={excluirEquipe} className="mt-3 border-t border-slate-100 pt-3">
                <input type="hidden" name="id" value={e.id} />
                <button className="text-xs font-semibold text-red-700 hover:underline">Excluir equipe vazia</button>
              </form>
            )}
          </div>
        ))}
        {(equipes ?? []).length === 0 && <p className="text-sm text-slate-500">Nenhuma equipe cadastrada ainda.</p>}
      </div>
    </>
  );
}
