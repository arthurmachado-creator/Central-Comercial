"use client";

import { useState } from "react";

/** Lista de operações: digita e adiciona; cada uma vira uma etiqueta removível. Envia name="operacoes" várias vezes. */
export function CampoOperacoes({ iniciais, sugestoes }: { iniciais: string[]; sugestoes: string[] }) {
  const [lista, setLista] = useState<string[]>(iniciais);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  function adicionar() {
    const v = texto.trim().replace(/\s+/g, " ");
    if (!v) return;
    if (v.length > 120) return setAviso("Nome muito longo (máximo 120 caracteres).");
    if (lista.some((x) => x.toLowerCase() === v.toLowerCase())) return setAviso("Essa operação já está na lista.");
    if (lista.length >= 30) return setAviso("Máximo de 30 operações.");
    setLista([...lista, v]);
    setTexto("");
    setAviso(null);
  }

  return (
    <div>
      <label htmlFor="nova-operacao" className="rotulo">Operações</label>
      {lista.map((o) => <input key={o} type="hidden" name="operacoes" value={o} />)}
      {lista.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {lista.map((o) => (
            <li key={o} className="inline-flex items-center gap-1 rounded-full border border-marca-600 bg-marca-50 py-1 pl-3 pr-1 text-sm font-semibold">
              {o}
              <button type="button" aria-label={`Tirar ${o}`} onClick={() => setLista(lista.filter((x) => x !== o))} className="rounded-full px-2 text-slate-500 hover:text-red-600">×</button>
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
      {aviso ? <p className="mt-1 text-xs text-red-600">{aviso}</p> : <p className="mt-1 text-xs text-slate-500">A pessoa pode ter várias. Digite e aperte Enter ou Adicionar; ao digitar aparecem as que já existem.</p>}
    </div>
  );
}
