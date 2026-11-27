"use client";

import { useActionState, useState, useTransition } from "react";
import { criarDecisao, mudarDecisao, type EstadoSemanal } from "./actions";
import { Aviso } from "@/components/aviso";
import { DIAS_SEMANA, type Decisao } from "@/lib/semanal";

export function FormDecisao({ equipeId, rito, nomesRitos }: { equipeId: string; rito: number | null; nomesRitos: Record<number, string> }) {
  const [estado, acao, pendente] = useActionState<EstadoSemanal, FormData>(criarDecisao, undefined);
  return (
    <form action={acao} key={estado?.salvoEm ?? "f"} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <input type="hidden" name="equipe_id" value={equipeId} />
      <div className="sm:col-span-2 lg:col-span-1">
        <label htmlFor="texto" className="rotulo">Decisão</label>
        <input id="texto" name="texto" required maxLength={500} className="campo" placeholder="Ex.: Ligações para o cliente B só à tarde até sexta" />
      </div>
      <div>
        <label htmlFor="responsavel" className="rotulo">Responsável</label>
        <input id="responsavel" name="responsavel" maxLength={120} className="campo" />
      </div>
      <div>
        <label htmlFor="prazo" className="rotulo">Prazo</label>
        <input id="prazo" name="prazo" type="date" className="campo" />
      </div>
      <div>
        <label htmlFor="dia_semana" className="rotulo">Rito</label>
        <select id="dia_semana" name="dia_semana" defaultValue={rito ?? ""} className="campo">
          <option value="">—</option>
          {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{DIAS_SEMANA[d]} · {nomesRitos[d]}</option>)}
        </select>
      </div>
      <div className="flex items-end"><button className="botao-primario w-full" disabled={pendente}>{pendente ? "Salvando…" : "Registrar"}</button></div>
      {estado?.erro && <div className="sm:col-span-2 lg:col-span-5"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2 lg:col-span-5"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
    </form>
  );
}

export function AcoesDecisao({ d }: { d: Decisao }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const mudar = (s: Decisao["status"]) => iniciar(async () => { const r = await mudarDecisao(d.id, s); setErro(r?.erro ?? null); });
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {d.status === "aberta" ? (
        <>
          <button type="button" disabled={pendente} onClick={() => mudar("cumprida")} className="botao-secundario px-3 py-1.5">Cumprida</button>
          <button type="button" disabled={pendente} onClick={() => mudar("cancelada")} className="px-2 text-xs font-semibold text-slate-500 hover:text-red-700">Cancelar</button>
        </>
      ) : (
        <button type="button" disabled={pendente} onClick={() => mudar("aberta")} className="px-2 text-xs font-semibold text-slate-500 hover:text-slate-900">Reabrir</button>
      )}
      {erro && <span role="alert" className="w-full text-right text-xs text-red-700">{erro}</span>}
    </div>
  );
}
