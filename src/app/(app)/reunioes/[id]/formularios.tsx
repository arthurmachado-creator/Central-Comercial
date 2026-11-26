"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarResultado, remarcar, excluirReuniao, type EstadoReuniao } from "../actions";
import { Aviso } from "@/components/aviso";

export function FormResultado({
  id,
  inicial,
  motivos,
}: {
  id: string;
  inicial: { resultado: string; proposta_enviada: boolean; valor: number | null; motivo_perda_id: string | null };
  motivos: { id: string; nome: string }[];
}) {
  const [estado, acao, pendente] = useActionState<EstadoReuniao, FormData>(salvarResultado, undefined);
  const [resultado, setResultado] = useState(inicial.resultado);
  const OPCOES = [
    ["em_negociacao", "Em negociação"],
    ["proposta_enviada", "Proposta enviada"],
    ["venda", "Venda fechada"],
    ["perdida", "Perdida"],
    ["sem_fit", "Sem fit"],
  ];
  return (
    <form action={acao} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <fieldset>
        <legend className="rotulo">Resultado</legend>
        <div className="flex flex-wrap gap-2">
          {OPCOES.map(([v, l]) => (
            <label key={v} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold ${resultado === v ? (v === "venda" ? "border-emerald-500 bg-emerald-500 text-tinta" : v === "perdida" || v === "sem_fit" ? "border-red-500 bg-red-500 text-tinta" : "border-marca-600 bg-marca-600 text-tinta") : "border-slate-300 text-slate-600 hover:text-slate-900"}`}>
              <input type="radio" name="resultado" value={v} checked={resultado === v} onChange={() => setResultado(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      {resultado === "venda" && (
        <div className="max-w-xs">
          <label htmlFor="valor" className="rotulo">Valor da venda (R$) *</label>
          <input id="valor" name="valor" inputMode="decimal" defaultValue={inicial.valor ? String(inicial.valor).replace(".", ",") : ""} placeholder="12.000,00" className="campo" />
        </div>
      )}
      {(resultado === "proposta_enviada" || resultado === "em_negociacao") && (
        <div className="max-w-xs">
          <label htmlFor="valor" className="rotulo">Valor da proposta (R$)</label>
          <input id="valor" name="valor" inputMode="decimal" defaultValue={inicial.valor ? String(inicial.valor).replace(".", ",") : ""} placeholder="Opcional" className="campo" />
        </div>
      )}
      {resultado === "perdida" && (
        <div className="max-w-sm">
          <label htmlFor="motivo_perda_id" className="rotulo">Motivo da perda *</label>
          <select id="motivo_perda_id" name="motivo_perda_id" defaultValue={inicial.motivo_perda_id ?? ""} className="campo">
            <option value="">Escolha…</option>
            {motivos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </div>
      )}
      {resultado !== "venda" && resultado !== "proposta_enviada" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="proposta_enviada" defaultChecked={inicial.proposta_enviada} className="h-4 w-4 accent-marca-600" /> Proposta foi enviada
        </label>
      )}
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="sucesso">{estado.ok}</Aviso>}
      <div><button className="botao-primario" disabled={pendente || resultado === "pendente"}>{pendente ? "Salvando…" : "Salvar resultado"}</button></div>
      <p className="text-xs text-slate-500">Salvar um resultado marca a reunião como realizada.</p>
    </form>
  );
}

export function FormRemarcar({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState<EstadoReuniao, FormData>(remarcar, undefined);
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor="rm-data" className="rotulo">Nova data</label>
        <input id="rm-data" name="data" type="date" required className="campo" />
      </div>
      <div>
        <label htmlFor="rm-hora" className="rotulo">Novo horário</label>
        <input id="rm-hora" name="hora" type="time" required className="campo" />
      </div>
      <button className="botao-secundario" disabled={pendente}>{pendente ? "Remarcando…" : "Remarcar"}</button>
      {estado?.erro && <p role="alert" className="w-full text-sm text-red-700">{estado.erro}</p>}
      <p className="w-full text-xs text-slate-500">Esta reunião fica como “remarcada” e uma nova é criada na nova data. A remarcação não conta como novo agendamento do SDR.</p>
    </form>
  );
}

export function ExcluirReuniao({ id }: { id: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState<EstadoReuniao>();
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirmar ? (
        <button type="button" className="botao-perigo" onClick={() => setConfirmar(true)}>Excluir reunião</button>
      ) : (
        <>
          <span className="text-sm text-slate-600">Excluir apaga a reunião dos indicadores. Para registrar que não aconteceu, prefira “Cancelada”.</span>
          <button type="button" className="botao bg-red-500 text-tinta hover:bg-red-400" disabled={pendente} onClick={() => iniciar(async () => setEstado(await excluirReuniao(id)))}>Confirmar exclusão</button>
          <button type="button" className="botao-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      )}
      {estado?.erro && <p role="alert" className="text-sm text-red-700">{estado.erro}</p>}
    </div>
  );
}
