import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { diasDoMes, ehDiaUtil, ehMes, ehUUID, hojeISO, mesVizinho, nomeMes, parseISO, pct } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_PRESENCA, type Funcao } from "@/lib/rotulos";

export const metadata = { title: "Relatório de presença" };

type Colab = { id: string; nome_completo: string; funcao: Funcao; data_admissao: string | null; equipe: { nome: string } | null };
type Pres = { colaborador_id: string; data: string; status: string; hora_entrada: string | null; justificativa: string | null };

const CODIGO: Record<string, { c: string; cls: string }> = {
  presente: { c: "P", cls: "bg-emerald-100 text-emerald-800" },
  atrasado: { c: "A", cls: "bg-amber-100 text-amber-800" },
  ausente: { c: "F", cls: "bg-red-100 text-red-800" },
  justificada: { c: "J", cls: "bg-slate-200 text-slate-700" },
  folga: { c: "O", cls: "bg-slate-100 text-slate-500" },
};

export default async function RelatorioPresencaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const mes = ehMes(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const lider = ehLider(perfil);
  const dias = diasDoMes(mes);

  let qc = supabase.from("colaboradores").select("id, nome_completo, funcao, data_admissao, equipe:equipe_id(nome)").eq("ativo", true).order("nome_completo");
  if (equipe) qc = qc.eq("equipe_id", equipe);
  const [{ data: colabsRaw }, { data: presRaw }, { data: equipes }] = await Promise.all([
    qc,
    supabase.from("presencas").select("colaborador_id, data, status, hora_entrada, justificativa").gte("data", dias[0]).lte("data", dias[dias.length - 1]),
    supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome"),
  ]);
  const colabs = (colabsRaw ?? []) as unknown as Colab[];
  const pres = (presRaw ?? []) as Pres[];
  const mapa = new Map(pres.map((p) => [`${p.colaborador_id}|${p.data}`, p]));
  const diasPassados = dias.filter((d) => d <= hoje && ehDiaUtil(d));

  const linhas = colabs.map((c) => {
    const t = { presente: 0, atrasado: 0, ausente: 0, justificada: 0, folga: 0, semRegistro: 0 };
    for (const d of dias) {
      const p = mapa.get(`${c.id}|${d}`);
      if (p) t[p.status as keyof typeof t]++;
      else if (d <= hoje && ehDiaUtil(d) && (!c.data_admissao || d >= c.data_admissao)) t.semRegistro++;
    }
    const base = t.presente + t.atrasado + t.ausente;
    return {
      c,
      t,
      assiduidade: base ? Math.round(((t.presente + t.atrasado) / base) * 1000) / 10 : null,
      pontualidade: t.presente + t.atrasado ? Math.round((t.presente / (t.presente + t.atrasado)) * 1000) / 10 : null,
    };
  });
  const tot = linhas.reduce(
    (a, l) => ({ p: a.p + l.t.presente, a: a.a + l.t.atrasado, f: a.f + l.t.ausente, j: a.j + l.t.justificada, o: a.o + l.t.folga, s: a.s + l.t.semRegistro }),
    { p: 0, a: 0, f: 0, j: 0, o: 0, s: 0 },
  );
  const assidGeral = tot.p + tot.a + tot.f ? Math.round(((tot.p + tot.a) / (tot.p + tot.a + tot.f)) * 1000) / 10 : null;
  const ocorrencias = pres
    .filter((p) => ["ausente", "atrasado", "justificada"].includes(p.status))
    .sort((a, b) => b.data.localeCompare(a.data));
  const nome = new Map(colabs.map((c) => [c.id, c.nome_completo]));
  const link = (m: string) => `/presenca/relatorio?mes=${m}${equipe ? `&equipe=${equipe}` : ""}`;

  return (
    <>
      <Cabecalho
        titulo={lider ? "Relatório de presença" : "Minha presença"}
        descricao={`${nomeMes(mes)} · ${diasPassados.length} dia(s) úteis até hoje`}
        acoes={lider && <Link href="/presenca" className="botao-secundario">Chamada do dia</Link>}
      />

      <form method="get" className="cartao mb-4 flex flex-wrap items-end gap-3 p-4">
        <Link href={link(mesVizinho(mes, -1))} className="botao-secundario" aria-label="Mês anterior">‹</Link>
        <div>
          <label htmlFor="mes" className="rotulo">Mês</label>
          <input id="mes" name="mes" type="month" defaultValue={mes} className="campo" />
        </div>
        <Link href={link(mesVizinho(mes, 1))} className="botao-secundario" aria-label="Próximo mês">›</Link>
        {lider && (
          <div>
            <label htmlFor="equipe" className="rotulo">Equipe</label>
            <select id="equipe" name="equipe" defaultValue={equipe} className="campo">
              <option value="">Todas</option>
              {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          </div>
        )}
        <button className="botao-secundario">Ver</button>
      </form>

      <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Assiduidade geral", pct(assidGeral)],
          ["Presenças", tot.p],
          ["Atrasos", tot.a],
          ["Faltas", tot.f],
          ["Justificadas / folgas", `${tot.j} / ${tot.o}`],
          ["Dias sem registro", tot.s],
        ].map(([t, v]) => (
          <div key={t as string} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
            <p className="text-2xl font-bold">{v}</p>
          </div>
        ))}
      </section>

      <section className="cartao mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="font-bold">Por colaborador</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(CODIGO).map(([s, v]) => (
              <span key={s} className="inline-flex items-center gap-1"><span className={`inline-flex h-5 w-5 items-center justify-center rounded font-bold ${v.cls}`}>{v.c}</span>{ROTULO_PRESENCA[s]}</span>
            ))}
            <span className="inline-flex items-center gap-1"><span className="inline-flex h-5 w-5 items-center justify-center rounded border border-dashed border-amber-400 text-amber-600">?</span>Sem registro</span>
          </div>
        </div>
        {linhas.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Nenhum colaborador ativo no filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500">
                  <th className="sticky left-0 z-10 min-w-[180px] bg-slate-50 px-3 py-2 text-left font-semibold">Colaborador</th>
                  {dias.map((d) => {
                    const dt = parseISO(d);
                    return (
                      <th key={d} className={`w-7 px-0.5 py-2 text-center font-semibold ${!ehDiaUtil(d) ? "text-slate-300" : ""} ${d === hoje ? "text-marca-700" : ""}`}>
                        {dt.getDate()}
                        <span className="block text-[10px] font-normal">{"DSTQQSS"[dt.getDay()]}</span>
                      </th>
                    );
                  })}
                  <th className="px-2 py-2 text-right font-semibold">P</th>
                  <th className="px-2 py-2 text-right font-semibold">A</th>
                  <th className="px-2 py-2 text-right font-semibold">F</th>
                  <th className="px-2 py-2 text-right font-semibold">J</th>
                  <th className="px-3 py-2 text-right font-semibold">Assiduidade</th>
                  <th className="px-3 py-2 text-right font-semibold">Pontualidade</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ c, t, assiduidade, pontualidade }) => (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2">
                      <Link href={`/equipe/${c.id}`} className="font-semibold text-marca-700 hover:underline">{c.nome_completo}</Link>
                      <span className="block text-[11px] text-slate-500">{ROTULO_FUNCAO[c.funcao]}{c.equipe ? ` · ${c.equipe.nome}` : ""}</span>
                    </td>
                    {dias.map((d) => {
                      const p = mapa.get(`${c.id}|${d}`);
                      const cod = p ? CODIGO[p.status] : null;
                      const falta = !p && d <= hoje && ehDiaUtil(d) && (!c.data_admissao || d >= c.data_admissao);
                      return (
                        <td key={d} className="px-0.5 py-2 text-center">
                          {cod ? (
                            <span title={`${ROTULO_PRESENCA[p!.status]}${p!.hora_entrada ? " · " + p!.hora_entrada.slice(0, 5) : ""}${p!.justificativa ? " · " + p!.justificativa : ""}`} className={`inline-flex h-6 w-6 items-center justify-center rounded font-bold ${cod.cls}`}>{cod.c}</span>
                          ) : falta ? (
                            lider ? (
                              <Link href={`/presenca?data=${d}`} title="Sem registro: clique para lançar" className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-amber-400 text-amber-600 hover:bg-amber-50">?</Link>
                            ) : (
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-amber-400 text-amber-600">?</span>
                            )
                          ) : (
                            <span className="text-slate-200">·</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right">{t.presente}</td>
                    <td className="px-2 py-2 text-right">{t.atrasado}</td>
                    <td className={`px-2 py-2 text-right ${t.ausente ? "font-bold text-red-700" : ""}`}>{t.ausente}</td>
                    <td className="px-2 py-2 text-right">{t.justificada}</td>
                    <td className="px-3 py-2 text-right">
                      <span className={assiduidade == null ? "selo-cinza" : assiduidade >= 95 ? "selo-verde" : assiduidade >= 85 ? "selo-amarelo" : "selo-vermelho"}>{pct(assiduidade)}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{pct(pontualidade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-4 py-3 text-xs text-slate-500">
          Assiduidade = dias trabalhados (presente + atrasado) ÷ (presente + atrasado + falta). Falta justificada e folga não contam contra. Pontualidade = presenças no horário ÷ dias trabalhados.
        </p>
      </section>

      <section className="cartao overflow-hidden">
        <h2 className="px-4 pt-4 font-bold">Ocorrências do mês</h2>
        {ocorrencias.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">Nenhuma falta, atraso ou justificativa no mês.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Data</th><th>Colaborador</th><th>Ocorrência</th><th>Entrada</th><th>Justificativa</th></tr></thead>
              <tbody>
                {ocorrencias.map((o) => (
                  <tr key={`${o.colaborador_id}${o.data}`}>
                    <td>{parseISO(o.data).toLocaleDateString("pt-BR")}</td>
                    <td>{nome.get(o.colaborador_id) ?? "—"}</td>
                    <td><span className={o.status === "ausente" ? "selo-vermelho" : o.status === "atrasado" ? "selo-amarelo" : "selo-cinza"}>{ROTULO_PRESENCA[o.status]}</span></td>
                    <td>{o.hora_entrada?.slice(0, 5) ?? "—"}</td>
                    <td className="max-w-md truncate">{o.justificativa ?? "—"}</td>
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
