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

/** Cores das fatias (hex, porque o SVG não usa as classes do Tailwind) */
export const CORES_PIZZA = {
  marca: "#c8d43a", verde: "#10b981", azul: "#0ea5e9", roxo: "#818cf8", cinza: "#6b7280", vermelho: "#ef4444", laranja: "#f59e0b", rosa: "#ec4899",
};
const SEQUENCIA = Object.values(CORES_PIZZA);

const compacto = (v: number, moeda?: boolean) =>
  (moeda ? "R$ " : "") + v.toLocaleString("pt-BR", { notation: v >= 10000 ? "compact" : "standard", maximumFractionDigits: v >= 10000 ? 1 : 0 });

/** Gráfico de pizza (rosca) com legenda: valor e % de cada fatia */
export function Pizza({
  titulo, subtitulo, itens, moeda, rotuloTotal = "total", rodape,
}: { titulo: string; subtitulo?: string; itens: ItemGrafico[]; moeda?: boolean; rotuloTotal?: string; rodape?: React.ReactNode }) {
  const lista = itens.map((i, n) => ({ ...i, valor: Math.max(0, Number(i.valor) || 0), cor: i.cor ?? SEQUENCIA[n % SEQUENCIA.length] }));
  const total = lista.reduce((a, i) => a + i.valor, 0);
  let acumulado = 0;
  return (
    <section className="cartao p-5">
      <h2 className="font-display text-xl uppercase tracking-wide">{titulo}</h2>
      {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
      {total === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Sem dados no período.</p>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
          <svg viewBox="0 0 42 42" className="h-44 w-44 shrink-0" role="img" aria-label={`${titulo}: ${lista.map((i) => `${i.rotulo} ${fmt(i.valor, moeda)}`).join(", ")}`}>
            <g transform="rotate(-90 21 21)">
            <circle cx="21" cy="21" r="15.915" fill="none" stroke="#262626" strokeWidth="7" />
            {lista.map((i) => {
              if (!i.valor) return null;
              const p = (i.valor / total) * 100;
              const offset = -acumulado;
              acumulado += p;
              return (
                <circle key={i.rotulo} cx="21" cy="21" r="15.915" fill="none" stroke={i.cor} strokeWidth="7" strokeDasharray={`${p} ${100 - p}`} strokeDashoffset={offset}>
                  <title>{`${i.rotulo}: ${fmt(i.valor, moeda)} (${String(Math.round(p * 10) / 10).replace(".", ",")}%)`}</title>
                </circle>
              );
            })}
            </g>
            <g>
              <text x="21" y="21" textAnchor="middle" className="fill-slate-900 font-display" style={{ fontSize: moeda ? 5 : 7 }}>{compacto(total, moeda)}</text>
              <text x="21" y="26.5" textAnchor="middle" className="fill-slate-500" style={{ fontSize: 2.8 }}>{rotuloTotal}</text>
            </g>
          </svg>
          <ul className="w-full min-w-0 flex-1 space-y-2">
            {lista.map((i) => {
              const p = Math.round((i.valor / total) * 1000) / 10;
              return (
                <li key={i.rotulo} className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-baseline gap-2 text-slate-700">
                    <i className="inline-block h-2.5 w-2.5 shrink-0 translate-y-px rounded-sm" style={{ background: i.cor }} />
                    <span className="truncate">{i.rotulo}{i.detalhe && <span className="ml-1 text-xs text-slate-500">{i.detalhe}</span>}</span>
                  </span>
                  <span className="shrink-0">
                    <strong className="text-slate-900">{fmt(i.valor, moeda)}</strong>
                    <span className="ml-2 inline-block w-12 text-right text-xs text-slate-500">{String(p).replace(".", ",")}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {rodape}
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
