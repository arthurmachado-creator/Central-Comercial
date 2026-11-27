"use client";

import { useState, useTransition } from "react";
import { alternarAtivo, enviarLinkSenha, excluirColaborador, type EstadoForm } from "../actions";
import { Aviso } from "@/components/aviso";

export function AcoesColaborador({ id, nome, ativo, proprio, temLogin = false }: { id: string; nome: string; ativo: boolean; proprio: boolean; temLogin?: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState<EstadoForm>();
  const [digitado, setDigitado] = useState("");
  const [pendente, iniciar] = useTransition();
  const primeiroNome = nome.split(" ")[0];
  const nomeConfere = digitado.trim().toLowerCase() === primeiroNome.toLowerCase();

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
          <button type="button" className="botao-perigo" disabled={pendente || proprio} onClick={() => { setConfirmar(true); setEstado(undefined); }}>
            Excluir usuário
          </button>
        ) : (
          <>
            <button
              type="button"
              className="botao bg-red-500 text-tinta hover:bg-red-400"
              disabled={pendente}
              onClick={() => iniciar(async () => setEstado(await excluirColaborador(id, false)))}
            >
              {pendente ? "Excluindo…" : "Confirmar exclusão"}
            </button>
            <button type="button" className="botao-secundario" onClick={() => { setConfirmar(false); setEstado(undefined); setDigitado(""); }}>Cancelar</button>
          </>
        )}
      </div>
      {proprio && <p className="text-xs text-slate-500">Você não pode inativar nem excluir o próprio cadastro.</p>}

      {/* Tem histórico: só exclui digitando o nome, e leva junto vendas, presença, prospecção, metas etc. */}
      {confirmar && estado?.temHistorico ? (
        <div className="rounded-xl border border-red-500/50 bg-red-500/5 p-4">
          <p className="text-sm font-bold text-red-400">{primeiroNome} já tem histórico no sistema.</p>
          <p className="mt-1 text-xs text-slate-600">
            Para manter os números, o normal é <strong>Inativar</strong>. Se for um cadastro de teste, você pode excluir tudo: o usuário, as vendas em que ele é o vendedor,
            presença, prospecção, metas e treinamentos dele. Reuniões em que ele foi só o SDR continuam, sem o SDR. <strong>Não dá para desfazer.</strong>
          </p>
          <label htmlFor="confirma-nome" className="rotulo mt-3">Digite <span className="normal-case">“{primeiroNome}”</span> para confirmar</label>
          <div className="flex flex-wrap gap-2">
            <input id="confirma-nome" value={digitado} onChange={(e) => setDigitado(e.target.value)} className="campo w-56" autoComplete="off" />
            <button
              type="button"
              className="botao bg-red-500 text-tinta hover:bg-red-400 disabled:opacity-40"
              disabled={!nomeConfere || pendente}
              onClick={() => iniciar(async () => setEstado(await excluirColaborador(id, true)))}
            >
              {pendente ? "Excluindo…" : "Excluir com todo o histórico"}
            </button>
          </div>
        </div>
      ) : (
        estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>
      )}
      {estado?.ok && <Aviso tipo="sucesso">{estado.ok}</Aviso>}
    </div>
  );
}
