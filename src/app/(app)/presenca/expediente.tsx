"use client";

import { useActionState } from "react";
import { salvarExpediente, type EstadoPresenca } from "./actions";

export function FormExpediente({ hora, tolerancia }: { hora: string; tolerancia: number }) {
  const [estado, acao, pendente] = useActionState<EstadoPresenca, FormData>(salvarExpediente, undefined);
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="hora_entrada" className="rotulo">Início do expediente</label>
        <input id="hora_entrada" name="hora_entrada" type="time" defaultValue={hora.slice(0, 5)} required className="campo w-32" />
      </div>
      <div>
        <label htmlFor="tolerancia_minutos" className="rotulo">Tolerância (min)</label>
        <input id="tolerancia_minutos" name="tolerancia_minutos" type="number" min={0} max={120} defaultValue={tolerancia} required className="campo w-28" />
      </div>
      <button className="botao-secundario" disabled={pendente}>{pendente ? "Salvando…" : "Salvar expediente"}</button>
      {estado?.erro && <p role="alert" className="text-sm text-red-700">{estado.erro}</p>}
      {estado?.ok && <p role="status" className="text-sm text-emerald-700">{estado.ok}</p>}
    </form>
  );
}
