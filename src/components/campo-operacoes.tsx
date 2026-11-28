"use client";

import { useState } from "react";

export type Papel = "sdr" | "closer" | "inside_sales";
const ROTULO: Record<Papel, string> = { sdr: "SDR", closer: "Closer", inside_sales: "Inside Sales" };
export type Papeis = Record<string, Papel>;

/**
 * Lista de operações: digita e adiciona; cada uma vira uma etiqueta removível,
 * com o papel da pessoa naquela operação (SDR ou Closer).
 * Envia name="operacoes" várias vezes e name="papeis_operacao" (JSON).
 */
export function CampoOperacoes({
  iniciais, papeisIniciais = {}, sugestoes, papelPadrao, aoMudarPapeis,
}: {
  iniciais: string[];
  papeisIniciais?: Papeis;
  sugestoes: string[];
  /** Papel que uma operação nova recebe (vem da função escolhida) */
  papelPadrao: Papel;
  aoMudarPapeis?: (p: Papeis) => void;
}) {
  const [lista, setLista] = useState<string[]>(iniciais);
  const [papeis, setPapeis] = useState<Papeis>(() => Object.fromEntries(iniciais.filter((o) => papeisIniciais[o]).map((o) => [o, papeisIniciais[o]])));
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const atualizar = (novaLista: string[], novosPapeis: Papeis) => {
    setLista(novaLista);
    setPapeis(novosPapeis);
    aoMudarPapeis?.(novosPapeis);
  };

  function adicionar() {
    const v = texto.trim().replace(/\s+/g, " ");
    if (!v) return;
    if (v.length > 120) return setAviso("Nome muito longo (máximo 120 caracteres).");
    if (lista.some((x) => x.toLowerCase() === v.toLowerCase())) return setAviso("Essa operação já está na lista.");
    if (lista.length >= 30) return setAviso("Máximo de 30 operações.");
    atualizar([...lista, v], { ...papeis, [v]: papelPadrao });
    setTexto("");
    setAviso(null);
  }
  const tirar = (o: string) => {
    const { [o]: _, ...resto } = papeis;
    void _;
    atualizar(lista.filter((x) => x !== o), resto);
  };
  const trocarPapel = (o: string, p: Papel) => atualizar(lista, { ...papeis, [o]: p });

  return (
    <div>
      <label htmlFor="nova-operacao" className="rotulo">Operações</label>
      {lista.map((o) => <input key={o} type="hidden" name="operacoes" value={o} />)}
      <input type="hidden" name="papeis_operacao" value={JSON.stringify(Object.fromEntries(lista.filter((o) => papeis[o]).map((o) => [o, papeis[o]])))} />
      {lista.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {lista.map((o) => (
            <li key={o} className="inline-flex items-center gap-1 rounded-full border border-marca-600 bg-marca-50 py-1 pl-3 pr-1 text-sm font-semibold">
              {o}
              <span className="ml-1 inline-flex overflow-hidden rounded-full border border-slate-300 text-[11px]" role="group" aria-label={`Papel em ${o}`}>
                {(["sdr", "closer", "inside_sales"] as Papel[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={papeis[o] === p}
                    onClick={() => trocarPapel(o, p)}
                    className={`px-2 py-0.5 font-bold ${papeis[o] === p ? "bg-marca-600 text-tinta" : "text-slate-500 hover:text-slate-900"}`}
                  >
                    {ROTULO[p]}
                  </button>
                ))}
              </span>
              <button type="button" aria-label={`Tirar ${o}`} onClick={() => tirar(o)} className="rounded-full px-2 text-slate-500 hover:text-red-600">×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id="nova-operacao"
          list="lista-operacoes"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }}
          maxLength={120}
          className="campo"
          placeholder="Ex.: Cliente Alfa, Inbound, Expansão Sul"
        />
        <button type="button" onClick={adicionar} className="botao-secundario shrink-0">Adicionar</button>
      </div>
      <datalist id="lista-operacoes">
        {sugestoes.filter((s) => !lista.includes(s)).map((o) => <option key={o} value={o} />)}
      </datalist>
      {aviso ? (
        <p className="mt-1 text-xs text-red-600">{aviso}</p>
      ) : (
        <p className="mt-1 text-xs text-slate-500">
          A pessoa pode ter várias operações. Em cada uma, marque se ela é <strong>SDR</strong>, <strong>Closer</strong> ou <strong>Inside Sales</strong> (prospecta e fecha): quem é SDR numa e Closer noutra vira SDR/Closer.
        </p>
      )}
    </div>
  );
}
