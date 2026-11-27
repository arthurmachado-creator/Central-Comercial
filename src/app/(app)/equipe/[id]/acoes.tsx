"use client";

import { useState, useTransition } from "react";
import { alternarAtivo, enviarLinkSenha, excluirColaborador, type EstadoForm } from "../actions";
import { Aviso } from "@/components/aviso";

export function AcoesColaborador({ id, ativo, proprio, temLogin = false }: { id: string; ativo: boolean; proprio: boolean; temLogin?: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState<EstadoForm>();
  const [pendente, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {temLogin && ativo && (
          <button type="button" className="botao-secundario" disabled={pendente} onClick={() => iniciar(async () => setEstado(await enviarLinkSenha(id)))} title="Manda um e-mail para a pessoa criar uma senha nova">
            Enviar link para criar senha
          </button>
        )}
        <button
          type="button"
          className="botao-secundario"
          disabled={pendente || proprio}
          onClick={() => iniciar(async () => setEstado(await alternarAtivo(id, !ativo)))}
        >
          {ativo ? "Inativar" : "Reativar"}
        </button>
        {!confirmar ? (
          <button type="button" className="botao-perigo" disabled={pendente || proprio} onClick={() => setConfirmar(true)}>
            Excluir
          </button>
        ) : (
          <>
            <button
              type="button"
              className="botao bg-red-500 text-tinta hover:bg-red-400"
              disabled={pendente}
              onClick={() => iniciar(async () => { setEstado(await excluirColaborador(id)); setConfirmar(false); })}
            >
              Confirmar exclusão definitiva
            </button>
            <button type="button" className="botao-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
          </>
        )}
      </div>
      {proprio && <p className="text-xs text-slate-500">Você não pode inativar nem excluir o próprio cadastro.</p>}
      {confirmar && <p className="text-xs text-slate-600">A exclusão só é permitida para quem não tem nenhum histórico. Quem já tem registros deve ser inativado.</p>}
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="sucesso">{estado.ok}</Aviso>}
    </div>
  );
}
