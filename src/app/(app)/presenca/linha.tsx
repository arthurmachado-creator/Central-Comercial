"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarPresenca, removerPresenca, type EstadoPresenca } from "./actions";

const OPCOES = [
  { v: "presente", l: "Presente", on: "bg-emerald-500 text-tinta border-emerald-500" },
  { v: "atrasado", l: "Atrasado", on: "bg-amber-400 text-tinta border-amber-400" },
  { v: "ausente", l: "Ausente", on: "bg-red-500 text-tinta border-red-500" },
  { v: "justificada", l: "Justificada", on: "bg-slate-600 text-tinta border-slate-600" },
  { v: "folga", l: "Folga", on: "bg-slate-500 text-tinta border-slate-500" },
];

export type RegistroPresenca = {
  status: string;
  hora_entrada: string | null;
  hora_saida: string | null;
  justificativa: string | null;
  observacoes_gestor: string | null;
} | null;

export function LinhaPresenca({ colaborador, data, registro }: { colaborador: { id: string; nome: string; detalhe: string }; data: string; registro: RegistroPresenca }) {
  const [estado, acao, pendente] = useActionState<EstadoPresenca, FormData>(salvarPresenca, undefined);
  const [status, setStatus] = useState(registro?.status ?? "");
  const [removendo, iniciar] = useTransition();
  const [estadoRem, setEstadoRem] = useState<EstadoPresenca>();
  const semHorario = ["ausente", "justificada", "folga"].includes(status);
  const msg = estadoRem ?? estado;
  const p = colaborador.id;

  return (
    <form action={acao} className={`cartao grid gap-3 p-4 lg:grid-cols-[minmax(160px,1fr)_auto] ${!registro ? "border-amber-300" : ""}`}>
      <input type="hidden" name="colaborador_id" value={p} />
      <input type="hidden" name="data" value={data} />
      <div className="min-w-0">
        <p className="truncate font-semibold">{colaborador.nome}</p>
        <p className="text-xs text-slate-500">{colaborador.detalhe}</p>
        {!registro && <span className="selo-amarelo mt-1">Sem registro</span>}
      </div>
      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="sr-only">Status de {colaborador.nome}</legend>
        {OPCOES.map((o) => (
          <label key={o.v} className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${status === o.v ? o.on : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"}`}>
            <input type="radio" name="status" value={o.v} checked={status === o.v} onChange={() => setStatus(o.v)} className="sr-only" />
            {o.l}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-[110px_110px_1fr_1fr_auto]">
        <div>
          <label htmlFor={`ent-${p}`} className="rotulo">Entrada</label>
          <input id={`ent-${p}`} name="hora_entrada" type="time" defaultValue={registro?.hora_entrada?.slice(0, 5) ?? ""} disabled={semHorario} className="campo disabled:bg-slate-50" />
        </div>
        <div>
          <label htmlFor={`sai-${p}`} className="rotulo">Saída</label>
          <input id={`sai-${p}`} name="hora_saida" type="time" defaultValue={registro?.hora_saida?.slice(0, 5) ?? ""} disabled={semHorario} className="campo disabled:bg-slate-50" />
        </div>
        <div>
          <label htmlFor={`jus-${p}`} className="rotulo">Justificativa{status === "justificada" ? " *" : ""}</label>
          <input id={`jus-${p}`} name="justificativa" defaultValue={registro?.justificativa ?? ""} maxLength={300} className="campo" placeholder={status === "justificada" ? "Obrigatória" : "Motivo, atestado…"} />
        </div>
        <div>
          <label htmlFor={`obs-${p}`} className="rotulo">Observação do gestor</label>
          <input id={`obs-${p}`} name="observacoes_gestor" defaultValue={registro?.observacoes_gestor ?? ""} maxLength={500} className="campo" />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="botao-primario" disabled={pendente || !status}>{pendente ? "Salvando…" : "Salvar"}</button>
          {registro && (
            <button
              type="button"
              className="botao-secundario"
              disabled={removendo}
              onClick={() => iniciar(async () => { setEstadoRem(await removerPresenca(p, data)); setStatus(""); })}
              title="Apagar o registro deste dia"
            >
              Limpar
            </button>
          )}
        </div>
      </div>
      {msg?.erro && <p role="alert" className="text-sm font-medium text-red-700 lg:col-span-2">{msg.erro}</p>}
      {msg?.ok && <p role="status" className="text-sm font-medium text-emerald-700 lg:col-span-2">{msg.ok}</p>}
    </form>
  );
}
