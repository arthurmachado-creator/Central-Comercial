"use client";

import { useActionState, useState, useTransition } from "react";
import { adicionarAcompanhamento, excluirRegistro, type EstadoLider } from "../actions";
import { Aviso } from "@/components/aviso";

export function FormAcompanhamento({ registroId, statusAtual }: { registroId: string; statusAtual: string }) {
  const [estado, acao, pendente] = useActionState<EstadoLider, FormData>(adicionarAcompanhamento, undefined);
  return (
    <form action={acao} key={estado?.salvoEm ?? "f"} className="flex flex-col gap-3">
      <input type="hidden" name="registro_id" value={registroId} />
      <div>
        <label htmlFor="nota" className="rotulo">Novo acompanhamento</label>
        <textarea id="nota" name="nota" rows={3} maxLength={2000} required className="campo" placeholder="O que foi conversado, a evolução que você viu e o próximo passo." />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="status_novo" className="rotulo">Mudar a situação para</label>
          <select id="status_novo" name="status_novo" defaultValue="" className="campo">
            <option value="">Manter como está</option>
            {statusAtual !== "em_andamento" && <option value="em_andamento">Em andamento</option>}
            {statusAtual !== "concluido" && <option value="concluido">Concluído</option>}
            {statusAtual !== "cancelado" && <option value="cancelado">Cancelado</option>}
            {statusAtual !== "aberto" && <option value="aberto">Reabrir</option>}
          </select>
        </div>
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : "Registrar acompanhamento"}</button>
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="sucesso">{estado.ok}</Aviso>}
    </form>
  );
}

export function ExcluirRegistro({ id }: { id: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState<EstadoLider>();
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirmar ? (
        <button type="button" className="botao-perigo" onClick={() => setConfirmar(true)}>Excluir registro</button>
      ) : (
        <>
          <span className="text-sm text-slate-600">Apaga o registro e toda a linha do tempo. Não dá para desfazer.</span>
          <button type="button" className="botao bg-red-500 text-tinta hover:bg-red-400" disabled={pendente} onClick={() => iniciar(async () => setEstado(await excluirRegistro(id)))}>Confirmar exclusão</button>
          <button type="button" className="botao-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      )}
      {estado?.erro && <p role="alert" className="text-sm text-red-700">{estado.erro}</p>}
    </div>
  );
}
