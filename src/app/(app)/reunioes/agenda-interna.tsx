"use client";

import { useState, useTransition } from "react";
import { concluirCompromisso, excluirCompromisso } from "./interna-actions";

export type Compromisso = {
  id: string; tipo: "equipe" | "lembrete"; titulo: string; quando: string; local: string | null; participantes: string | null;
  observacoes: string | null; concluido: boolean; passou: boolean; meu: boolean;
};

function Item({ c, podeMexer }: { c: Compromisso; podeMexer: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  return (
    <li className={`flex flex-wrap items-start gap-3 px-4 py-3 ${c.concluido ? "opacity-60" : ""}`}>
      <span className={c.tipo === "equipe" ? "selo-azul" : "selo-amarelo"}>{c.tipo === "equipe" ? "Equipe" : "Lembrete"}</span>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${c.concluido ? "line-through" : ""}`}>{c.titulo}</p>
        <p className="text-xs text-slate-500">
          {c.quando}{c.local ? ` · ${c.local}` : ""}{c.participantes ? ` · ${c.participantes}` : ""}
        </p>
        {c.observacoes && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-slate-600">{c.observacoes}</p>}
        {erro && <p role="alert" className="text-xs text-red-700">{erro}</p>}
      </div>
      {podeMexer && (
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <button type="button" disabled={pendente} className="botao-secundario px-3 py-1" onClick={() => iniciar(async () => setErro((await concluirCompromisso(c.id, !c.concluido)).erro ?? null))}>
            {c.concluido ? "Reabrir" : "Feito"}
          </button>
          {!confirmar ? (
            <button type="button" className="px-2 text-xs font-semibold text-slate-500 hover:text-red-700" onClick={() => setConfirmar(true)}>Excluir</button>
          ) : (
            <button type="button" disabled={pendente} className="botao-perigo px-3 py-1" onClick={() => iniciar(async () => setErro((await excluirCompromisso(c.id)).erro ?? null))}>Confirmar</button>
          )}
        </div>
      )}
    </li>
  );
}

export function AgendaInterna({ itens, gestor }: { itens: Compromisso[]; gestor: boolean }) {
  return (
    <ul className="divide-y divide-slate-200">
      {itens.map((c) => <Item key={c.id} c={c} podeMexer={c.meu || (gestor && c.tipo === "equipe")} />)}
    </ul>
  );
}
