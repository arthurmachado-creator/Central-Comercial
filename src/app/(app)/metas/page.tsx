import Link from "next/link";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { dataBR, hojeISO, moeda, num } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_METRICA, type Funcao, FUNCOES_COMERCIAIS } from "@/lib/rotulos";
import { FormNovaMeta, AcoesMeta } from "./form-meta";

export const metadata = { title: "Metas" };

type Meta = {
  id: string; escopo: string; funcao: Funcao | null; equipe_id: string | null; colaborador_id: string | null; periodo: string; metrica: string;
  valor: number; vigencia_inicio: string; vigencia_fim: string | null;
  equipe: { nome: string } | null; colaborador: { nome_completo: string } | null;
};

const PERIODO: Record<string, string> = { diaria: "por dia", semanal: "por semana", mensal: "por mês" };
const ESCOPOS = [
  ["individual", "Metas individuais", "Valem só para a pessoa e têm prioridade sobre todas as outras."],
  ["equipe", "Metas por equipe", "Valem para quem está na equipe (e na função, se escolhida)."],
  ["funcao", "Metas por função", "Valem para todos de uma função, como todos os SDRs."],
  ["geral", "Metas gerais", "Valem para todo o time quando não houver uma mais específica."],
] as const;

export default async function MetasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const gestor = perfil.nivel_acesso === "gestor";
  const hoje = hojeISO();
  const verEncerradas = sp.encerradas === "1";

  const [{ data: raw }, { data: equipes }, { data: pessoas }] = await Promise.all([
    supabase.from("metas").select("*, equipe:equipe_id(nome), colaborador:colaborador_id(nome_completo)").order("metrica").order("vigencia_inicio", { ascending: false }),
    supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).in("funcao", FUNCOES_COMERCIAIS).order("nome_completo"),
  ]);
  const todas = (raw ?? []) as unknown as Meta[];
  const vigente = (m: Meta) => m.vigencia_inicio <= hoje && (!m.vigencia_fim || m.vigencia_fim >= hoje);
  const futura = (m: Meta) => m.vigencia_inicio > hoje;
  const metas = verEncerradas ? todas : todas.filter((m) => vigente(m) || futura(m));
  const encerradas = todas.filter((m) => m.vigencia_fim && m.vigencia_fim < hoje).length;
  const alvo = (m: Meta) =>
    m.escopo === "individual" ? m.colaborador?.nome_completo ?? "—"
      : m.escopo === "equipe" ? `${m.equipe?.nome ?? "—"}${m.funcao ? " · " + ROTULO_FUNCAO[m.funcao] + "s" : ""}`
        : m.escopo === "funcao" ? `Todos os ${m.funcao ? ROTULO_FUNCAO[m.funcao] : ""}s`
          : "Todo o time";

  return (
    <>
      <Cabecalho
        titulo={gestor ? "Metas" : "Minhas metas"}
        descricao="A meta mais específica vence: individual, depois equipe, depois função, depois geral. Meta diária × dias úteis do período; semanal e mensal são proporcionais."
        acoes={<Link href="/performance" className="botao-secundario">Ver performance</Link>}
      />

      {gestor && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Nova meta</h2>
          <FormNovaMeta equipes={equipes ?? []} pessoas={(pessoas ?? []).map((p) => ({ id: p.id, nome: p.nome_completo }))} inicio={`${hoje.slice(0, 7)}-01`} />
          <p className="mt-3 text-xs text-slate-500">
            Para mudar uma meta a partir de hoje sem alterar o histórico, use “Encerrar” na meta antiga e crie a nova. “Salvar” troca o valor também no passado.
          </p>
        </section>
      )}

      <div className="mb-3 flex justify-end">
        {encerradas > 0 && (
          <Link href={verEncerradas ? "/metas" : "/metas?encerradas=1"} className="text-sm font-semibold text-marca-700 hover:underline">
            {verEncerradas ? "Esconder metas encerradas" : `Mostrar ${encerradas} meta(s) encerrada(s)`}
          </Link>
        )}
      </div>

      {metas.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhuma meta cadastrada. Sem meta, os painéis mostram “Sem meta” e o semáforo fica cinza.
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {ESCOPOS.map(([esc, titulo, desc]) => {
            const lista = metas.filter((m) => m.escopo === esc);
            if (!lista.length) return null;
            return (
              <section key={esc} className="cartao overflow-hidden">
                <div className="px-4 pt-4">
                  <h2 className="font-display text-xl uppercase tracking-wide">{titulo}</h2>
                  <p className="text-xs text-slate-500">{desc}</p>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="tabela">
                    <thead><tr><th>Para</th><th>Métrica</th><th className="text-right">Meta</th><th>Vigência</th><th>Situação</th>{gestor && <th className="text-right">Ações</th>}</tr></thead>
                    <tbody>
                      {lista.map((m) => (
                        <tr key={m.id}>
                          <td className="font-semibold text-slate-900">{alvo(m)}</td>
                          <td>{ROTULO_METRICA[m.metrica]}</td>
                          <td className="text-right font-semibold">{m.metrica === "faturamento" ? moeda(m.valor) : num(m.valor)} <span className="font-normal text-slate-500">{PERIODO[m.periodo]}</span></td>
                          <td>{dataBR(m.vigencia_inicio)} {m.vigencia_fim ? `até ${dataBR(m.vigencia_fim)}` : "em diante"}</td>
                          <td><span className={vigente(m) ? "selo-verde" : futura(m) ? "selo-azul" : "selo-cinza"}>{vigente(m) ? "Vigente" : futura(m) ? "Começa depois" : "Encerrada"}</span></td>
                          {gestor && <td><AcoesMeta id={m.id} valor={Number(m.valor)} faturamento={m.metrica === "faturamento"} vigente={vigente(m)} /></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
