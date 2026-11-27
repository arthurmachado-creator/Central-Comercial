/** Gráficos simples, sem bibliotecas: barras horizontais com % e colunas por dia. */

export type ItemGrafico = { rotulo: string; valor: number; cor?: string; detalhe?: string };

const fmt = (v: number, moeda?: boolean) =>
  moeda ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Barras horizontais. modo "parte" = % do total (ex.: canais); modo "funil" = % da primeira barra */
export function BarrasHorizontais({ titulo, subtitulo, itens, modo = "parte", moeda }: { titulo: string; subtitulo?: string; itens: ItemGrafico[]; modo?: "parte" | "funil"; moeda?: boolean }) {
  const total = itens.reduce((a, i) => a + i.valor, 0);
  const base = modo === "funil" ? itens[0]?.valor ?? 0 : total;
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <section className="cartao p-5">
      <h2 className="font-display text-xl uppercase tracking-wide">{titulo}</h2>
      {subtitulo && <p className="mb-3 text-xs text-slate-500">{subtitulo}</p>}
      {total === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Sem dados no período.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {itens.map((i) => {
            const p = base > 0 ? Math.round((i.valor / base) * 1000) / 10 : 0;
            return (
              <li key={i.rotulo}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-slate-700">{i.rotulo}{i.detalhe && <span className="ml-1 text-xs text-slate-500">{i.detalhe}</span>}</span>
                  <span className="shrink-0">
                    <strong className="text-slate-900">{fmt(i.valor, moeda)}</strong>
                    <span className="ml-2 text-xs text-slate-500">{String(p).replace(".", ",")}%</span>
                  </span>
                </div>
                <div className="h-3 rounded bg-slate-100">
                  <div className={`h-full rounded ${i.cor ?? "bg-marca-600"}`} style={{ width: `${i.valor ? Math.max(2, (i.valor / max) * 100) : 0}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Colunas por dia (uma ou duas séries) */
export function ColunasPorDia({
  titulo, dias, series, moeda,
}: { titulo: string; dias: { rotulo: string; valores: number[] }[]; series: { nome: string; cor: string }[]; moeda?: boolean }) {
  const max = Math.max(1, ...dias.flatMap((d) => d.valores));
  const vazio = dias.every((d) => d.valores.every((v) => v === 0));
  return (
    <section className="cartao p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl uppercase tracking-wide">{titulo}</h2>
        <div className="flex gap-3 text-xs text-slate-500">
          {series.map((s) => <span key={s.nome} className="inline-flex items-center gap-1"><i className={`inline-block h-2.5 w-2.5 rounded-sm ${s.cor}`} />{s.nome}</span>)}
        </div>
      </div>
      {vazio ? (
        <p className="mt-3 text-sm text-slate-500">Sem dados no período.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <div className="flex h-44 min-w-full items-end gap-1" style={{ minWidth: `${dias.length * 28}px` }}>
            {dias.map((d) => (
              <div key={d.rotulo} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.rotulo}: ${d.valores.map((v, i) => `${series[i]?.nome} ${fmt(v, moeda)}`).join(" · ")}`}>
                <div className="flex h-full w-full items-end justify-center gap-0.5">
                  {d.valores.map((v, i) => (
                    <div key={i} className={`w-full max-w-[14px] rounded-t ${series[i]?.cor ?? "bg-marca-600"}`} style={{ height: `${v ? Math.max(3, (v / max) * 100) : 0}%` }} />
                  ))}
                </div>
                <span className="text-[10px] text-slate-500">{d.rotulo}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
