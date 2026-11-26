import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { ehDataISO, ehUUID, hojeISO, intervalo, num, pct, type Periodo } from "@/lib/formato";

export const metadata = { title: "Painel dos SDRs" };

type Linha = {
  colaborador_id: string; nome: string; prospeccoes: number; ligacoes: number; ligacoes_atendidas: number; mensagens: number;
  contatos_efetivos: number; leads_trabalhados: number; leads_qualificados: number; reunioes_agendadas: number; reunioes_confirmadas: number;
  reunioes_realizadas: number; no_show: number; reunioes_perdidas: number; taxa_conexao: number | null; taxa_conversao: number | null;
  taxa_comparecimento: number | null; meta_prospeccoes: number | null; meta_agendadas: number | null; atingimento: number | null; semaforo: string;
};

export default async function SdrPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "mes" ? sp.periodo : "semana";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);
  const lider = ehLider(perfil);

  const [{ data: raw, error }, { data: equipes }] = await Promise.all([
    supabase.rpc("desempenho_sdr", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
  ]);
  const linhas = ((raw ?? []) as Linha[])
    .map((l) => ({ ...l, ...Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v])) }) as Linha)
    .sort((a, b) => b.reunioes_agendadas - a.reunioes_agendadas || b.prospeccoes - a.prospeccoes);
  const soma = (k: keyof Linha) => linhas.reduce((a, l) => a + Number(l[k] ?? 0), 0);
  const t = {
    prosp: soma("prospeccoes"), lig: soma("ligacoes"), lat: soma("ligacoes_atendidas"), cont: soma("contatos_efetivos"),
    lq: soma("leads_qualificados"), ag: soma("reunioes_agendadas"), conf: soma("reunioes_confirmadas"), real: soma("reunioes_realizadas"), ns: soma("no_show"),
  };
  const taxa = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  const funil = [
    ["Prospecções", t.prosp],
    ["Contatos efetivos", t.cont],
    ["Leads qualificados", t.lq],
    ["Reuniões agendadas", t.ag],
    ["Reuniões realizadas", t.real],
  ] as const;
  const maxFunil = Math.max(1, ...funil.map(([, v]) => v));

  return (
    <>
      <Cabecalho
        titulo={lider ? "Painel dos SDRs" : "Minha prospecção"}
        descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)}
        acoes={<Link href="/prospeccao" className="botao-secundario">Lançar prospecção</Link>}
      />
      <FiltroPeriodo caminho="/sdr" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} />
      {error && <div className="mb-4"><Aviso tipo="erro">Não foi possível calcular. Confira se o arquivo 0005 do banco foi rodado no Supabase.</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Prospecções", num(t.prosp), `${num(t.lig)} ligações`],
          ["Taxa de conexão", pct(taxa(t.lat, t.lig)), `${num(t.lat)} ligações atendidas`],
          ["Contatos efetivos", num(t.cont), `${num(t.lq)} leads qualificados`],
          ["Reuniões agendadas", num(t.ag), `${num(t.conf)} confirmadas`],
          ["Conversão", pct(taxa(t.ag, t.cont)), "Agendadas ÷ contatos efetivos"],
          ["Comparecimento", pct(taxa(t.real, t.real + t.ns)), `${num(t.real)} realizadas · ${num(t.ns)} no-show`],
        ].map(([titulo, v, s]) => (
          <div key={titulo} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
            <p className="font-display text-3xl text-slate-900">{v}</p>
            <p className="text-[11px] text-slate-500">{s}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <section className="cartao overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 className="font-display text-xl uppercase tracking-wide">Ranking de produtividade</h2>
            <span className="text-xs text-slate-500">Ordenado por reuniões agendadas · semáforo pela meta de agendamentos</span>
          </div>
          {linhas.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-slate-500">Nenhum SDR ativo{equipe ? " nesta equipe" : ""}.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>#</th><th>SDR</th><th className="text-right">Prospecções</th><th className="text-right">Ligações</th><th className="text-right">Conexão</th>
                    <th className="text-right">Mensagens</th><th className="text-right">Contatos</th><th className="text-right">Leads qualif.</th>
                    <th className="text-right">Agendadas</th><th className="text-right">Confirmadas</th><th className="text-right">Realizadas</th>
                    <th className="text-right">Perdidas</th><th className="text-right">Conversão</th><th className="text-right">Comparec.</th><th className="text-right">Meta</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => (
                    <tr key={l.colaborador_id}>
                      <td className={i === 0 && l.reunioes_agendadas > 0 ? "font-display text-lg text-marca-600" : "text-slate-500"}>{i + 1}</td>
                      <td><Link href={`/equipe/${l.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{l.nome}</Link></td>
                      <td className="text-right">
                        {num(l.prospeccoes)}
                        {l.meta_prospeccoes ? <span className="block text-[11px] text-slate-500">meta {num(l.meta_prospeccoes)}</span> : null}
                      </td>
                      <td className="text-right">{num(l.ligacoes)}</td>
                      <td className="text-right">{pct(l.taxa_conexao)}</td>
                      <td className="text-right">{num(l.mensagens)}</td>
                      <td className="text-right">{num(l.contatos_efetivos)}</td>
                      <td className="text-right">{num(l.leads_qualificados)}</td>
                      <td className="text-right font-semibold">{num(l.reunioes_agendadas)}{l.meta_agendadas ? <span className="block text-[11px] font-normal text-slate-500">meta {num(l.meta_agendadas)}</span> : null}</td>
                      <td className="text-right">{num(l.reunioes_confirmadas)}</td>
                      <td className="text-right">{num(l.reunioes_realizadas)}</td>
                      <td className="text-right">{num(l.reunioes_perdidas)}<span className="block text-[11px] text-slate-500">{num(l.no_show)} no-show</span></td>
                      <td className="text-right">{pct(l.taxa_conversao)}</td>
                      <td className="text-right">{pct(l.taxa_comparecimento)}</td>
                      <td className="text-right"><span className={corSemaforo(l.semaforo)}>{l.atingimento == null ? "Sem meta" : pct(l.atingimento)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-4 py-3 text-xs text-slate-500">
            Conexão = atendidas ÷ ligações. Conversão = agendadas ÷ contatos efetivos. Comparecimento = realizadas ÷ (realizadas + no-show). Perdidas = no-show + canceladas. Remarcações não contam como novo agendamento.
          </p>
        </section>

        <section className="cartao p-5">
          <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Funil do período</h2>
          <ol className="space-y-3">
            {funil.map(([rot, v], i) => {
              const anterior = i > 0 ? funil[i - 1][1] : null;
              return (
                <li key={rot}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="text-slate-600">{rot}</span>
                    <span>
                      <strong className="text-slate-900">{num(v)}</strong>
                      {anterior ? <span className="ml-2 text-xs text-slate-500">{pct(taxa(v, anterior))} da etapa anterior</span> : null}
                    </span>
                  </div>
                  <div className="h-3 rounded bg-slate-100">
                    <div className="h-full rounded bg-marca-600" style={{ width: `${v ? Math.max(2, (v / maxFunil) * 100) : 0}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}
