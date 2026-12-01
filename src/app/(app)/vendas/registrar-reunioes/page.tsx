import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { diretorio, operacoesPorPessoa } from "@/lib/pessoas";
import { dataBR, ehUUID, hojeISO, somarDias } from "@/lib/formato";
import { FUNCOES_COMERCIAIS, ROTULO_FUNCAO } from "@/lib/rotulos";
import { DesfazerLote, FormReunioesLote } from "./form";

export const metadata = { title: "Registrar reuniões" };

type LinhaLote = { lote_id: string; sdr_id: string | null; closer_id: string | null; status: string; agendada_em: string; operacao: string | null; criado_em: string };

export default async function RegistrarReunioesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) redirect("/vendas");
  const sp = await searchParams;
  const hoje = hojeISO();

  const [time, ops, { data: recentes, error }] = await Promise.all([
    diretorio(supabase),
    operacoesPorPessoa(supabase),
    supabase
      .from("reunioes")
      .select("lote_id, sdr_id, closer_id, status, agendada_em, operacao, criado_em")
      .not("lote_id", "is", null)
      .gte("agendada_em", somarDias(hoje, -30))
      .order("criado_em", { ascending: false })
      .limit(3000),
  ]);
  const pessoas = time
    .filter((t) => FUNCOES_COMERCIAIS.includes(t.funcao))
    .sort((a, b) => a.nome.localeCompare(b.nome))
    .map((t) => ({ id: t.id, nome: t.nome, funcao: t.funcao, rotuloFuncao: ROTULO_FUNCAO[t.funcao] ?? t.funcao, operacoes: ops.get(t.id) ?? [] }));
  const nome = new Map(time.map((t) => [t.id, t.nome]));

  // Agrupa os lançamentos (um por lote)
  const lotes = new Map<string, { pessoa: string; papel: string; dia: string; operacao: string | null; feitas: number; noShow: number; canceladas: number; reagendadas: number; quando: string }>();
  ((error ? [] : recentes) ?? []).forEach((r: LinhaLote) => {
    const l = lotes.get(r.lote_id) ?? {
      pessoa: nome.get((r.closer_id ?? r.sdr_id)!) ?? "—",
      papel: r.sdr_id && r.closer_id ? "SDR e closer" : r.sdr_id ? "SDR" : "Closer",
      dia: r.agendada_em, operacao: r.operacao, feitas: 0, noShow: 0, canceladas: 0, reagendadas: 0, quando: r.criado_em,
    };
    if (r.status === "realizada") l.feitas++;
    else if (r.status === "no_show") l.noShow++;
    else if (r.status === "cancelada") l.canceladas++;
    else if (r.status === "remarcada") l.reagendadas++;
    lotes.set(r.lote_id, l);
  });
  const inicial = ehUUID(sp.pessoa) && pessoas.some((p) => p.id === sp.pessoa) ? sp.pessoa! : "";

  return (
    <>
      <Cabecalho
        titulo="Registrar reuniões"
        descricao="Lance de uma vez quantas reuniões a pessoa fez no dia, quantos no-shows, cancelamentos e reagendamentos. Entra nos painéis, metas e relatórios."
        acoes={<Link href="/vendas" className="botao-secundario">Voltar</Link>}
      />
      <div className="cartao mb-6 max-w-3xl p-6">
        <FormReunioesLote pessoas={pessoas} hoje={hoje} inicial={inicial} />
      </div>

      <section className="cartao max-w-3xl overflow-hidden">
        <h2 className="px-4 py-3 font-display text-xl uppercase tracking-wide">Últimos lançamentos</h2>
        {error ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Rode o arquivo supabase/migrations/0020_reunioes_em_lote.sql no Supabase para ver e desfazer lançamentos.</p>
        ) : lotes.size === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Nenhum lançamento nos últimos 30 dias.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr><th>Dia</th><th>Pessoa</th><th className="text-right">Feitas</th><th className="text-right">No-show</th><th className="text-right">Canceladas</th><th className="text-right">Reagendadas</th><th /></tr>
              </thead>
              <tbody>
                {[...lotes.entries()].slice(0, 40).map(([id, l]) => (
                  <tr key={id}>
                    <td>{dataBR(l.dia)}</td>
                    <td>
                      <span className="font-semibold text-slate-900">{l.pessoa}</span>
                      <span className="block text-[11px] text-slate-500">como {l.papel}{l.operacao ? ` · ${l.operacao}` : ""}</span>
                    </td>
                    <td className="text-right font-semibold">{l.feitas}</td>
                    <td className="text-right">{l.noShow}</td>
                    <td className="text-right">{l.canceladas}</td>
                    <td className="text-right">{l.reagendadas}</td>
                    <td className="text-right"><DesfazerLote loteId={id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
