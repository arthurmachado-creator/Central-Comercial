import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataBR } from "@/lib/formato";
import { listarOperacoes, operacoesDe, semAcento, ROTULO_PAPEL } from "@/lib/pessoas";
import { FUNCOES, ROTULO_FUNCAO, ROTULO_NIVEL_CURTO, type Funcao, type Nivel } from "@/lib/rotulos";

export const metadata = { title: "Admin" };

type Linha = {
  id: string; nome_completo: string; email: string | null; cargo: string | null; funcao: Funcao; nivel_acesso: Nivel;
  data_admissao: string | null; ativo: boolean; user_id: string | null; admin_sistema?: boolean; operacao?: string | null; operacoes?: string[] | null; papeis_operacao?: Record<string, string> | null;
  equipe: { nome: string } | null; supervisor: { nome_completo: string } | null;
};

export default async function EquipePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.nivel_acesso === "colaborador") redirect(`/equipe/${perfil.id}`);
  const sp = await searchParams;
  const busca = (sp.q ?? "").trim().slice(0, 60);
  const funcao = FUNCOES.includes(sp.funcao as Funcao) ? (sp.funcao as Funcao) : "";
  const status = sp.status === "inativos" || sp.status === "todos" ? sp.status : "ativos";
  const equipe = /^[0-9a-f-]{36}$/i.test(sp.equipe ?? "") ? sp.equipe! : "";
  const operacao = (sp.op ?? "").trim().slice(0, 120);
  // Só letras, números, espaço e pontuação simples entram no filtro (vírgula e parênteses quebram a busca)
  const termo = busca.replace(/[%_,()*\\]/g, " ").trim();

  // Nome e operações são filtrados aqui depois (a pessoa pode ter várias operações)
  const consulta = (colunaOp: string) => {
    let q = supabase
      .from("colaboradores")
      .select(`id, nome_completo, email, cargo, funcao, nivel_acesso, data_admissao, ativo, user_id, admin_sistema, ${colunaOp}equipe:equipe_id(nome), supervisor:supervisor_id(nome_completo)`)
      .order("nome_completo");
    if (funcao) q = q.eq("funcao", funcao);
    if (equipe) q = q.eq("equipe_id", equipe);
    if (status === "ativos") q = q.eq("ativo", true);
    if (status === "inativos") q = q.eq("ativo", false);
    return q;
  };

  let [{ data, error }, { data: equipes }, operacoes] = await Promise.all([
    consulta("operacoes, operacao, papeis_operacao, "),
    supabase.from("equipes").select("id, nome").order("nome"),
    listarOperacoes(supabase),
  ]);
  // Banco ainda sem os papéis (0018), sem a lista de operações (0012) ou sem o campo Operação (0009)
  if (error?.code === "42703") ({ data, error } = await consulta("operacoes, operacao, "));
  if (error?.code === "42703") ({ data, error } = await consulta("operacao, "));
  if (error?.code === "42703") ({ data, error } = await consulta(""));
  const linhas = ((data ?? []) as unknown as Linha[]).filter((c) => {
    if (operacao && !operacoesDe(c).some((o) => semAcento(o) === semAcento(operacao))) return false;
    if (termo && !semAcento(c.nome_completo).includes(semAcento(termo)) && !operacoesDe(c).some((o) => semAcento(o).includes(semAcento(termo)))) return false;
    return true;
  });
  const gestor = perfil.nivel_acesso === "gestor";

  return (
    <>
      <Cabecalho
        titulo={gestor ? "Admin" : "Equipe"}
        descricao={gestor ? "Usuários do sistema: cadastro, nível de acesso, login e status. Clique em Editar para alterar uma pessoa." : "Pessoas da sua equipe."}
        acoes={gestor && <Link href="/equipe/novo" className="botao-primario">Novo colaborador</Link>}
      />
      {sp.excluido && <div className="mb-4"><Aviso tipo="sucesso">Colaborador excluído.</Aviso></div>}

      <form method="get" className="cartao mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="q" className="rotulo">Buscar por nome ou operação</label>
          <input id="q" name="q" defaultValue={busca} className="campo" placeholder="Digite parte do nome ou da operação" />
        </div>
        <div>
          <label htmlFor="op" className="rotulo">Operação</label>
          <select id="op" name="op" defaultValue={operacao} className="campo">
            <option value="">Todas</option>
            {operacoes.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="funcao" className="rotulo">Função</label>
          <select id="funcao" name="funcao" defaultValue={funcao} className="campo">
            <option value="">Todas</option>
            {FUNCOES.map((f) => <option key={f} value={f}>{ROTULO_FUNCAO[f]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="equipe" className="rotulo">Equipe</label>
          <select id="equipe" name="equipe" defaultValue={equipe} className="campo">
            <option value="">Todas</option>
            {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="status" className="rotulo">Status</label>
            <select id="status" name="status" defaultValue={status} className="campo">
              <option value="ativos">Ativos</option>
              <option value="inativos">Inativos</option>
              <option value="todos">Todos</option>
            </select>
          </div>
          <button className="botao-secundario">Filtrar</button>
        </div>
      </form>

      {error && <Aviso tipo="erro">Não foi possível carregar os colaboradores.</Aviso>}

      <div className="cartao overflow-hidden">
        {linhas.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {busca || funcao || equipe || operacao ? "Nenhum colaborador encontrado com esses filtros." : "Nenhum colaborador cadastrado ainda."}
            {gestor && !busca && <div className="mt-3"><Link href="/equipe/novo" className="botao-primario">Cadastrar o primeiro</Link></div>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr><th>Nome</th><th>Função</th><th>Operações</th><th>Equipe</th><th>Supervisor</th><th>Admissão</th><th>Acesso</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {linhas.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td>
                      <Link href={`/equipe/${c.id}`} className="font-semibold text-marca-700 hover:underline">{c.nome_completo}</Link>
                      {c.cargo && <span className="block text-xs text-slate-500">{c.cargo}</span>}
                    </td>
                    <td>{ROTULO_FUNCAO[c.funcao]}</td>
                    <td>
                      {operacoesDe(c).length ? (
                        <span className="flex flex-wrap gap-1">
                          {operacoesDe(c).map((o) => (
                            <Link key={o} href={`/equipe?op=${encodeURIComponent(o)}`} className={`rounded-full border px-2 py-0.5 text-xs font-semibold hover:border-marca-600 hover:text-marca-600 ${operacao && semAcento(o) === semAcento(operacao) ? "border-marca-600 text-marca-600" : "border-slate-300"}`}>{o}{c.papeis_operacao?.[o] ? <span className="ml-1 text-[10px] font-bold uppercase text-marca-600">{ROTULO_PAPEL[c.papeis_operacao[o]]}</span> : null}</Link>
                          ))}
                        </span>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                    <td>{c.equipe?.nome ?? <span className="text-slate-400">—</span>}</td>
                    <td>{c.supervisor?.nome_completo ?? <span className="text-slate-400">—</span>}</td>
                    <td>{dataBR(c.data_admissao)}</td>
                    <td>
                      {ROTULO_NIVEL_CURTO[c.nivel_acesso]}
                      <span className="block text-xs text-slate-500">{c.user_id ? "Login criado" : c.email ? "Aguardando primeiro acesso" : "Sem login"}</span>
                    </td>
                    <td><span className={c.ativo ? "selo-verde" : "selo-cinza"}>{c.ativo ? "Ativo" : "Inativo"}</span>{c.admin_sistema && <span className="selo-azul ml-1">Admin</span>}</td>
                    <td className="text-right"><Link href={`/equipe/${c.id}#editar`} className="botao-secundario px-3 py-1.5">{gestor ? "Editar" : "Ver"}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">{linhas.length} colaborador(es)</p>
    </>
  );
}
