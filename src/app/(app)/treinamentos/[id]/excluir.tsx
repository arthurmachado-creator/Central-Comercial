"use client";

import { useState, useTransition } from "react";
import { excluirTreinamento, type EstadoTreino } from "../actions";

export function ExcluirTreinamento({ id }: { id: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState<EstadoTreino>();
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirmar ? (
        <button type="button" className="botao-perigo" onClick={() => setConfirmar(true)}>Excluir treinamento</button>
      ) : (
        <>
          <span className="text-sm text-slate-600">Apaga o treinamento e as presenças e notas dele.</span>
          <button type="button" className="botao bg-red-500 text-tinta hover:bg-red-400" disabled={pendente} onClick={() => iniciar(async () => setEstado(await excluirTreinamento(id)))}>
            Confirmar exclusão
          </button>
          <button type="button" className="botao-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      )}
      {estado?.erro && <p role="alert" className="text-sm text-red-700">{estado.erro}</p>}
    </div>
  );
}
