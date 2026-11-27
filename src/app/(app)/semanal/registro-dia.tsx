"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { salvarObservacao, type EstadoSemanal } from "./actions";
import { Aviso } from "@/components/aviso";

export type Dia = { data: string; rotulo: string; observacao: string | null; autor: string | null };

function JanelaDia({ dia, equipeId, podeGerir, fechar }: { dia: Dia; equipeId: string; podeGerir: boolean; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [estado, acao, pendente] = useActionState<EstadoSemanal, FormData>(salvarObservacao, undefined);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    if (estado?.ok) ref.current?.close();
  }, [estado]);
  return (
    <dialog
      ref={ref}
      onClose={fechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-auto max-h-[92dvh] w-[min(620px,94vw)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-black/70"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold">Dia {dia.rotulo}</h2>
            <p className="text-sm text-slate-500">Os números do dia saem sozinhos dos lançamentos. Aqui fica a impressão do gestor.</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} className="rounded-md p-2 text-slate-500 hover:bg-slate-50" aria-label="Fechar">✕</button>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/presenca?data=${dia.data}`} className="botao-secundario px-3 py-1.5">Presença do dia</Link>
          <Link href={`/prospeccao?data=${dia.data}`} className="botao-secundario px-3 py-1.5">Prospecção do dia</Link>
          <Link href={`/reunioes?periodo=dia&data=${dia.data}`} className="botao-secundario px-3 py-1.5">Reuniões do dia</Link>
          <Link href={`/?periodo=dia&data=${dia.data}&equipe=${equipeId}`} className="botao-secundario px-3 py-1.5">Resultados do dia</Link>
        </div>
        {podeGerir ? (
          <form action={acao} className="flex flex-col gap-3">
            <input type="hidden" name="equipe_id" value={equipeId} />
            <input type="hidden" name="data" value={dia.data} />
            <div>
              <label htmlFor={`obs-${dia.data}`} className="rotulo">Observação do dia</label>
              <textarea id={`obs-${dia.data}`} name="texto" defaultValue={dia.observacao ?? ""} rows={5} maxLength={2000} className="campo" placeholder="Como o time estava, o que chamou atenção, o que precisa de ação amanhã." />
              <p className="mt-1 text-xs text-slate-500">Deixe em branco e salve para apagar.</p>
            </div>
            {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
            <div><button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : "Salvar observação"}</button></div>
          </form>
        ) : (
          <p className="whitespace-pre-line text-sm text-slate-800">{dia.observacao ?? "Sem observação neste dia."}</p>
        )}
      </div>
    </dialog>
  );
}

export function RegistroDia({ dias, equipeId, podeGerir, unico = false }: { dias: Dia[]; equipeId: string; podeGerir: boolean; unico?: boolean }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const atual = dias.find((d) => d.data === aberto);
  return (
    <>
      <div className={unico ? "grid grid-cols-1 gap-2" : "grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-5"}>
        {dias.map((d) => (
          <div key={d.data} className="rounded-lg border border-slate-200 p-3">
            <p className="font-semibold">{d.rotulo}</p>
            <p className="line-clamp-2 text-xs text-slate-500">{d.observacao ?? "Sem observação"}</p>
            <button type="button" onClick={() => setAberto(d.data)} className="mt-1 text-xs font-bold text-slate-900 underline hover:text-marca-600">Abrir o dia</button>
          </div>
        ))}
      </div>
      {atual && <JanelaDia key={atual.data} dia={atual} equipeId={equipeId} podeGerir={podeGerir} fechar={() => setAberto(null)} />}
    </>
  );
}
