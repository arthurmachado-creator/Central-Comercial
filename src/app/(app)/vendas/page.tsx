import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { dataBR, ehDataISO, ehUUID, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_RESULTADO, type Funcao } from "@/lib/rotulos";
import { diretorio } from "@/lib/pessoas";

export const metadata = { title: "Vendas" };

type Linha = {
  colaborador_id: string; nome: string; funcao: Funcao; reunioes_recebidas: number; reunioes_realizadas: number; no_show: number;
  propostas: number; negociacoes_abertas: number; vendas: number; vendas_perdidas: number; faturamento: number;
  ticket_medio: number | null; taxa_conversao: number | null; meta_faturamento: number | null; atingimento: number | null; semaforo: string;
};

export default async function VendasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "semana" ? sp.periodo : "mes";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);
  const lider = ehLider(perfil);

  const [{ data: raw, error }, { data: motivosRaw }, { data: negociacoes }, { data: equipes }, time] = await Promise.all([
    supabase.rpc("desempenho_vendas", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    supabase.from("reunioes").select("id, lead_nome, empresa, resultado, valor, data_hora, closer_id").in("resultado", ["em_negociacao", "proposta_enviada"]).order("data_hora", { ascending: false }).limit(15),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
    diretorio(supabase),
  ]);
  const linhas = ((raw ?? []) as Linha[]).sort((a, b) => Number(b.faturamento) - Number(a.faturamento) || b.vendas - a.vendas);
  const motivos = (motivosRaw ?? []) as { motivo: string; quantidade: number }[];
  const maxMotivo = Math.max(1, ...motivos.map((m) => Number(m.quantidade)));
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const soma = (k: keyof Linha) => linhas.reduce((a, l) => a + Number(l[k] ?? 0), 0);
  const t = {
    rec: soma("reunioes_recebidas"), real: soma("reunioes_realizadas"), ns: soma("no_show"), prop: soma("propostas"), neg: soma("negociacoes_abertas"),
    ven: soma("vendas"), perd: soma("vendas_perdidas"), fat: soma("faturamento"), meta: soma("meta_faturamento"),
  };
  const taxa = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  const ating = taxa(t.fat, t.meta);

  return (
    <>
      <Cabecalho titulo={lider ? "Vendas" : "Minhas vendas"} descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} acoes={<Link href="/reunioes" className="botao-secundario">Agenda de reuniões</Link>} />
      <FiltroPeriodo caminho="/vendas" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} />
      {error && <div className="mb-4"><Aviso tipo="erro">Não foi possível calcular. Confira se o arquivo 0005 do banco foi rodado no Supabase.</Aviso></div>}

      <section className="mb-6 grid gap-4 lg:grid-cols-[1fr_3fr]">
        <div className="cartao flex flex-col justify-between gap-3 p-5">
          <div>
            <p className="rotulo">Faturamento</p>
            <p className="font-display text-4xl text-slate-900">{moeda(t.fat)}</p>
            <p className="text-sm text-slate-500">{t.meta ? `Meta ${moeda(t.meta)} · ${pct(ating)}` : "Sem meta de faturamento cadastrada"}</p>
          </div>
          {t.meta > 0 && (
            <div className="h-2 rounded bg-slate-100">
              <div className={`h-full rounded ${ating! >= 100 ? "bg-emerald-500" : ating! >= 70 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${Math.min(100, ating ?? 0)}%` }} />
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Reuniões recebidas", num(t.rec), `${num(t.ns)} no-show`],
            ["Realizadas", num(t.real), `Comparecimento ${pct(taxa(t.real, t.real + t.ns))}`],
            ["Propostas enviadas", num(t.prop), `${num(t.neg)} negociações abertas`],
            ["Vendas fechadas", num(t.ven), `${num(t.perd)} perdidas`],
            ["Conversão", pct(taxa(t.ven, t.real)), "Vendas ÷ reuniões realizadas"],
            ["Ticket médio", t.ven ? moeda(t.fat / t.ven) : "—", ""],
            ["Taxa de perda", pct(taxa(t.perd, t.ven + t.perd)), "Perdidas ÷ (vendas + perdidas)"],
            ["Proposta → venda", pct(taxa(t.ven, t.prop)), ""],
          ].map(([titulo, v, s]) => (
            <div key={titulo} className="cartao p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
              <p className="font-display text-2xl text-slate-900">{v}</p>
              {s && <p className="text-[11px] text-slate-500">{s}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="cartao mb-6 overflow-hidden">
        <h2 className="px-4 py-3 font-display text-xl uppercase tracking-wide">Performance individual</h2>
        {linhas.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Nenhum closer ou vendedor ativo{equipe ? " nesta equipe" : ""}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th><th>Vendedor</th><th className="text-right">Recebidas</th><th className="text-right">Realizadas</th><th className="text-right">Propostas</th>
                  <th className="text-right">Negociações</th><th className="text-right">Vendas</th><th className="text-right">Perdidas</th><th className="text-right">Conversão</th>
                  <th className="text-right">Ticket médio</th><th className="text-right">Faturamento</th><th className="text-right">Meta</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={l.colaborador_id}>
                    <td className={i === 0 && Number(l.faturamento) > 0 ? "font-display text-lg text-marca-600" : "text-slate-500"}>{i + 1}</td>
                    <td><Link href={`/equipe/${l.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{l.nome}</Link><span className="block text-[11px] text-slate-500">{ROTULO_FUNCAO[l.funcao]}</span></td>
                    <td className="text-right">{num(l.reunioes_recebidas)}</td>
                    <td className="text-right">{num(l.reunioes_realizadas)}<span className="block text-[11px] text-slate-500">{num(l.no_show)} no-show</span></td>
                    <td className="text-right">{num(l.propostas)}</td>
                    <td className="text-right">{num(l.negociacoes_abertas)}</td>
                    <td className="text-right font-semibold">{num(l.vendas)}</td>
                    <td className="text-right">{num(l.vendas_perdidas)}</td>
                    <td className="text-right">{pct(l.taxa_conversao)}</td>
                    <td className="text-right">{l.ticket_medio ? moeda(l.ticket_medio) : "—"}</td>
                    <td className="text-right font-semibold">{moeda(l.faturamento)}{l.meta_faturamento ? <span className="block text-[11px] font-normal text-slate-500">meta {moeda(l.meta_faturamento)}</span> : null}</td>
                    <td className="text-right"><span className={corSemaforo(l.semaforo)}>{l.atingimento == null ? "Sem meta" : pct(l.atingimento)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Motivos de perda</h2>
          {motivos.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma venda perdida no período.</p>
          ) : (
            <ul className="space-y-3">
              {motivos.map((m) => (
                <li key={m.motivo}>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-slate-700">{m.motivo}</span><strong className="text-slate-900">{num(m.quantidade)}</strong></div>
                  <div className="h-2.5 rounded bg-slate-100"><div className="h-full rounded bg-red-500" style={{ width: `${(Number(m.quantidade) / maxMotivo) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="cartao overflow-hidden">
          <h2 className="px-5 pt-5 font-display text-xl uppercase tracking-wide">Negociações abertas</h2>
          {(negociacoes ?? []).length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhuma negociação ou proposta em aberto.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-200">
              {(negociacoes ?? []).map((n) => (
                <li key={n.id}>
                  <Link href={`/reunioes/${n.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900">{n.lead_nome}{n.empresa ? <span className="font-normal text-slate-500"> · {n.empresa}</span> : null}</span>
                      <span className="block text-xs text-slate-500">{n.closer_id ? nome.get(n.closer_id) : "Sem vendedor"} · reunião em {dataBR(n.data_hora)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="selo-amarelo">{ROTULO_RESULTADO[n.resultado]}</span>
                      {n.valor ? <span className="block text-xs text-slate-500">{moeda(n.valor)}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
