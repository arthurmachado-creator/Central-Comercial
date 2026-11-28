import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { corSemaforo } from "@/components/filtro-periodo";
import { dataBR, moeda, num, pct } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_METRICA, type Funcao } from "@/lib/rotulos";

type Meta = { metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string };
type Desemp = {
  nome: string; funcao: Funcao; dias_presente: number; dias_ausente: number; dias_atrasado: number; dias_justificada: number;
  prospeccoes: number; ligacoes: number; contatos_efetivos: number; reunioes_agendadas: number; reunioes_realizadas: number;
  vendas: number; faturamento: number; atingimento: number | null; semaforo: string; metrica_principal: string | null;
};

const barra = (s: string) => (s === "verde" ? "bg-emerald-500" : s === "amarelo" ? "bg-amber-400" : "bg-red-500");
const fmt = (m: string, v: number) => (m === "faturamento" ? moeda(v) : num(Math.round(v * 10) / 10));

/** Desempenho de uma pessoa no período: números, metas e evolução dia a dia */
export async function Individual({
  supabase, pessoa, inicio, fim, metas, lider,
}: { supabase: SupabaseClient; pessoa: string; inicio: string; fim: string; metas: Meta[]; lider: boolean }) {
  const [{ data: dRaw }, { data: colab }, { data: ativ }, { data: reun }] = await Promise.all([
    supabase.rpc("desempenho_colaboradores", { p_inicio: inicio, p_fim: fim, p_equipe: null, p_colaborador: pessoa }),
    supabase.from("colaboradores").select("nome_completo, funcao, cargo, equipe:equipe_id(nome)").eq("id", pessoa).maybeSingle(),
    supabase.from("atividades_diarias").select("data, prospeccoes, ligacoes, contatos_efetivos").eq("colaborador_id", pessoa).gte("data", inicio).lte("data", fim),
    supabase.from("reunioes").select("agendada_em, data_hora, status, resultado, valor, sdr_id, closer_id, reuniao_origem_id")
      .or(`sdr_id.eq.${pessoa},closer_id.eq.${pessoa}`).gte("data_hora", `${inicio}T00:00:00-03:00`).lte("data_hora", `${fim}T23:59:59-03:00`),
  ]);
  if (!colab) return null; // pessoa fora do alcance de quem vê (permissões do banco)
  const c = colab as unknown as { nome_completo: string; funcao: Funcao; cargo: string | null; equipe: { nome: string } | null };
  const d = ((dRaw ?? []) as Desemp[])[0];

  // Evolução dia a dia
  const porDia = new Map<string, { prosp: number; lig: number; cont: number; agend: number; real: number; vendas: number; fat: number }>();
  const dia = (k: string) => {
    if (!porDia.has(k)) porDia.set(k, { prosp: 0, lig: 0, cont: 0, agend: 0, real: 0, vendas: 0, fat: 0 });
    return porDia.get(k)!;
  };
  (ativ ?? []).forEach((a) => {
    const x = dia(a.data);
    x.prosp += a.prospeccoes; x.lig += a.ligacoes; x.cont += a.contatos_efetivos;
  });
  ((reun ?? []) as { agendada_em: string; data_hora: string; status: string; resultado: string; valor: number | null; sdr_id: string | null; closer_id: string | null; reuniao_origem_id: string | null }[]).forEach((r) => {
    const dataReuniao = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(r.data_hora));
    if (r.sdr_id === pessoa && !r.reuniao_origem_id && r.agendada_em >= inicio && r.agendada_em <= fim) dia(r.agendada_em).agend++;
    if (r.status === "realizada") dia(dataReuniao).real++;
    if (r.closer_id === pessoa && r.resultado === "venda") {
      dia(dataReuniao).vendas++;
      dia(dataReuniao).fat += Number(r.valor ?? 0);
    }
  });
  const linhas = [...porDia.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const maxProsp = Math.max(1, ...linhas.map(([, v]) => v.prosp));
  const ehVendedor = c.funcao === "closer" || c.funcao === "vendedor" || c.funcao === "sdr_closer" || c.funcao === "inside_sales";
  const base = d ? d.dias_presente + d.dias_atrasado + d.dias_ausente : 0;
  const assid = d && base ? Math.round(((d.dias_presente + d.dias_atrasado) / base) * 1000) / 10 : null;

  return (
    <section className="mb-8 flex flex-col gap-4">
      <div className="cartao flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-marca-600">Desempenho individual</p>
          <h2 className="font-display text-3xl uppercase tracking-wide text-slate-900">{c.nome_completo}</h2>
          <p className="text-sm text-slate-500">{ROTULO_FUNCAO[c.funcao]}{c.cargo ? ` · ${c.cargo}` : ""}{c.equipe ? ` · ${c.equipe.nome}` : ""} · {dataBR(inicio)} a {dataBR(fim)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {d?.atingimento != null && <span className={`${corSemaforo(d.semaforo)} text-sm`}>{pct(d.atingimento)} da meta principal</span>}
          {lider && <Link href={`/equipe/${pessoa}`} className="botao-secundario">Ver cadastro</Link>}
          {lider && <Link href="/performance" className="botao-secundario">Ver todos</Link>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Assiduidade", pct(assid), d ? `${d.dias_ausente} faltas · ${d.dias_atrasado} atrasos` : ""],
          ...(ehVendedor
            ? [
                ["Reuniões realizadas", num(d?.reunioes_realizadas), ""],
                ["Vendas", num(d?.vendas), ""],
                ["Faturamento", moeda(d?.faturamento), ""],
                ["Ticket médio", d?.vendas ? moeda(Number(d.faturamento) / Number(d.vendas)) : "—", ""],
                ["Conversão", pct(d?.reunioes_realizadas ? Math.round((Number(d.vendas) / Number(d.reunioes_realizadas)) * 1000) / 10 : null), "vendas ÷ realizadas"],
              ]
            : [
                ["Prospecções", num(d?.prospeccoes), `${num(d?.ligacoes)} ligações`],
                ["Contatos efetivos", num(d?.contatos_efetivos), ""],
                ["Reuniões agendadas", num(d?.reunioes_agendadas), ""],
                ["Reuniões realizadas", num(d?.reunioes_realizadas), ""],
                ["Conversão", pct(d?.contatos_efetivos ? Math.round((Number(d.reunioes_agendadas) / Number(d.contatos_efetivos)) * 1000) / 10 : null), "agendadas ÷ contatos"],
              ]),
        ].map(([t, v, s]) => (
          <div key={t} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
            <p className="font-display text-2xl text-slate-900">{v}</p>
            {s && <p className="text-[11px] text-slate-500">{s}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="cartao p-5">
          <h3 className="mb-3 font-display text-xl uppercase tracking-wide">Metas</h3>
          {metas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma meta vale para esta pessoa no período. <Link href="/metas" className="font-semibold underline hover:text-marca-600">Definir metas</Link></p>
          ) : (
            <ul className="space-y-3">
              {metas.map((m) => (
                <li key={m.metrica}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-slate-700">{ROTULO_METRICA[m.metrica]}</span>
                    <span className="text-xs text-slate-500"><strong className="text-slate-900">{fmt(m.metrica, m.realizado)}</strong> de {fmt(m.metrica, m.meta)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 flex-1 rounded bg-slate-100"><div className={`h-full rounded ${barra(m.semaforo)}`} style={{ width: `${Math.min(100, m.atingimento)}%` }} /></div>
                    <span className={`w-14 text-right text-xs font-bold ${m.semaforo === "verde" ? "text-emerald-700" : m.semaforo === "amarelo" ? "text-amber-700" : "text-red-700"}`}>{pct(m.atingimento)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cartao overflow-hidden">
          <h3 className="px-5 pt-5 font-display text-xl uppercase tracking-wide">Dia a dia</h3>
          {linhas.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhum lançamento ou reunião no período.</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Dia</th>
                    {!ehVendedor && <th>Prospecções</th>}
                    {!ehVendedor && <th className="text-right">Contatos</th>}
                    {!ehVendedor && <th className="text-right">Agendadas</th>}
                    <th className="text-right">Realizadas</th>
                    {ehVendedor && <th className="text-right">Vendas</th>}
                    {ehVendedor && <th className="text-right">Faturamento</th>}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map(([k, v]) => (
                    <tr key={k}>
                      <td>{dataBR(k)}</td>
                      {!ehVendedor && (
                        <td className="min-w-[160px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 rounded bg-slate-100"><div className="h-full rounded bg-marca-600" style={{ width: `${(v.prosp / maxProsp) * 100}%` }} /></div>
                            <span className="w-10 text-right">{num(v.prosp)}</span>
                          </div>
                        </td>
                      )}
                      {!ehVendedor && <td className="text-right">{num(v.cont)}</td>}
                      {!ehVendedor && <td className="text-right">{num(v.agend)}</td>}
                      <td className="text-right">{num(v.real)}</td>
                      {ehVendedor && <td className="text-right">{num(v.vendas)}</td>}
                      {ehVendedor && <td className="text-right">{moeda(v.fat)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
