"use client";

import { useState, useTransition } from "react";
import { marcarChamada, type StatusChamada } from "../actions";

const OPCOES: { v: StatusChamada; l: string; on: string }[] = [
  { v: "presente", l: "Presente", on: "border-emerald-500 bg-emerald-500 text-tinta" },
  { v: "atrasado", l: "Atrasado", on: "border-amber-400 bg-amber-400 text-tinta" },
  { v: "ausente", l: "Faltou", on: "border-red-500 bg-red-500 text-tinta" },
  { v: "justificado", l: "Justificou", on: "border-slate-600 bg-slate-600 text-tinta" },
];

export function LinhaChamada({
  ritualId,
  data,
  pessoa,
  inicial,
}: {
  ritualId: string;
  data: string;
  pessoa: { id: string; nome: string; detalhe: string };
  inicial: { status: StatusChamada | null; observacao: string | null };
}) {
  const [status, setStatus] = useState<StatusChamada | null>(inicial.status);
  const [obs, setObs] = useState(inicial.observacao ?? "");
  const [obsSalva, setObsSalva] = useState(inicial.observacao ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();

  const salvar = (novo: StatusChamada | null, observacao: string) => {
    const anterior = status;
    setStatus(novo);
    setErro(null);
    iniciar(async () => {
      const r = await marcarChamada(ritualId, data, pessoa.id, novo, observacao);
      if (r?.erro) {
        setStatus(anterior);
        setErro(r.erro);
      } else setObsSalva(observacao);
    });
  };

  return (
    <li className={`grid gap-3 px-4 py-3 md:grid-cols-[minmax(180px,1fr)_auto_minmax(200px,1fr)] md:items-center ${!status ? "bg-amber-50/40" : ""}`}>
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-900">{pessoa.nome}</p>
        <p className="text-xs text-slate-500">{pessoa.detalhe}</p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Presença de ${pessoa.nome}`}>
        {OPCOES.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={status === o.v}
            disabled={salvando}
            onClick={() => salvar(status === o.v ? null : o.v, obs)}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${status === o.v ? o.on : "border-slate-300 text-slate-600 hover:border-slate-500 hover:text-slate-900"}`}
          >
            {o.l}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          onBlur={() => status && obs !== obsSalva && salvar(status, obs)}
          onKeyDown={(e) => e.key === "Enter" && status && salvar(status, obs)}
          maxLength={300}
          disabled={!status}
          placeholder={status ? "Observação (salva ao sair do campo)" : "Marque a presença primeiro"}
          aria-label={`Observação sobre ${pessoa.nome}`}
          className="campo py-1.5 disabled:opacity-50"
        />
        <span className="w-14 shrink-0 text-right text-xs text-slate-500" aria-live="polite">
          {salvando ? "Salvando" : erro ? "" : status ? "Salvo" : ""}
        </span>
      </div>
      {erro && <p role="alert" className="text-xs font-medium text-red-700 md:col-span-3">{erro}</p>}
    </li>
  );
}
