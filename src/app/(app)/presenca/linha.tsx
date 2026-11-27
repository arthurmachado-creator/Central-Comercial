"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarPresenca, removerPresenca, type EstadoPresenca } from "./actions";

/**
 * Escolhas da presença. "Chegou depois" = veio trabalhar, mas não estava na daily
 * (fica como atrasado, com o horário de chegada obrigatório).
 */
type Escolha = "daily" | "depois" | "faltou" | "justificada" | "folga";
const STATUS_DE: Record<Escolha, string> = { daily: "presente", depois: "atrasado", faltou: "ausente", justificada: "justificada", folga: "folga" };

export type RegistroPresenca = {
  status: string;
  hora_entrada: string | null;
  hora_saida: string | null;
  justificativa: string | null;
  observacoes_gestor: string | null;
} | null;

export function LinhaPresenca({
  colaborador,
  data,
  registro,
  ritualId,
  nomeDaily,
  statusDaily,
}: {
  colaborador: { id: string; nome: string; detalhe: string };
  data: string;
  registro: RegistroPresenca;
  ritualId: string | null;
  nomeDaily: string | null;
  statusDaily: string | null;
}) {
  const [estado, acao, pendente] = useActionState<EstadoPresenca, FormData>(salvarPresenca, undefined);
  const inicial: Escolha | "" = !registro
    ? ""
    : registro.status === "presente"
      ? "daily"
      : registro.status === "atrasado"
        ? "depois"
        : registro.status === "ausente"
          ? "faltou"
          : (registro.status as Escolha);
  const [escolha, setEscolha] = useState<Escolha | "">(inicial);
  const [removendo, iniciar] = useTransition();
  const [estadoRem, setEstadoRem] = useState<EstadoPresenca>();
  const veio = escolha === "daily" || escolha === "depois";
  const msg = estadoRem ?? estado;
  const p = colaborador.id;
  const temDaily = Boolean(ritualId);

  const OPCOES: { v: Escolha; l: string; on: string }[] = [
    { v: "daily", l: temDaily ? "Presente na daily" : "Presente", on: "bg-emerald-500 text-tinta border-emerald-500" },
    { v: "depois", l: temDaily ? "Chegou depois da daily" : "Chegou atrasado", on: "bg-amber-400 text-tinta border-amber-400" },
    { v: "faltou", l: "Não compareceu", on: "bg-red-500 text-tinta border-red-500" },
    { v: "justificada", l: "Falta justificada", on: "bg-slate-600 text-tinta border-slate-600" },
    { v: "folga", l: "Folga", on: "bg-slate-500 text-tinta border-slate-500" },
  ];

  return (
    <form action={acao} className={`cartao grid gap-3 p-4 ${!registro ? "border-amber-300" : ""}`}>
      <input type="hidden" name="colaborador_id" value={p} />
      <input type="hidden" name="data" value={data} />
      {ritualId && <input type="hidden" name="ritual_id" value={ritualId} />}
      {escolha && <input type="hidden" name="status" value={STATUS_DE[escolha]} />}
      {escolha === "depois" && <input type="hidden" name="depois_da_daily" value="1" />}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{colaborador.nome}</p>
          <p className="text-xs text-slate-500">{colaborador.detalhe}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {!registro && <span className="selo-amarelo">Sem registro</span>}
            {temDaily && statusDaily && (
              <span className={statusDaily === "presente" ? "selo-verde" : statusDaily === "justificado" ? "selo-cinza" : "selo-vermelho"}>
                {statusDaily === "presente" ? `Esteve na ${nomeDaily ?? "daily"}` : statusDaily === "justificado" ? `${nomeDaily ?? "Daily"}: justificou` : `Não esteve na ${nomeDaily ?? "daily"}`}
              </span>
            )}
          </div>
        </div>
        <fieldset className="flex flex-wrap items-center gap-1.5">
          <legend className="sr-only">Presença de {colaborador.nome}</legend>
          {OPCOES.map((o) => (
            <button
              key={o.v}
              type="button"
              aria-pressed={escolha === o.v}
              onClick={() => setEscolha(o.v)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${escolha === o.v ? o.on : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"}`}
            >
              {o.l}
            </button>
          ))}
        </fieldset>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[130px_130px_1fr_1fr_auto]">
        <div>
          <label htmlFor={`ent-${p}`} className="rotulo">Chegada{escolha === "depois" ? " *" : ""}</label>
          <input id={`ent-${p}`} name="hora_entrada" type="time" defaultValue={registro?.hora_entrada?.slice(0, 5) ?? ""} disabled={!veio} className="campo disabled:opacity-40" />
        </div>
        <div>
          <label htmlFor={`sai-${p}`} className="rotulo">Saída</label>
          <input id={`sai-${p}`} name="hora_saida" type="time" defaultValue={registro?.hora_saida?.slice(0, 5) ?? ""} disabled={!veio} className="campo disabled:opacity-40" />
        </div>
        <div>
          <label htmlFor={`jus-${p}`} className="rotulo">Justificativa{escolha === "justificada" ? " *" : ""}</label>
          <input id={`jus-${p}`} name="justificativa" defaultValue={registro?.justificativa ?? ""} maxLength={300} className="campo" placeholder={escolha === "justificada" ? "Obrigatória" : "Motivo, atestado…"} />
        </div>
        <div>
          <label htmlFor={`obs-${p}`} className="rotulo">Observação do gestor</label>
          <input id={`obs-${p}`} name="observacoes_gestor" defaultValue={registro?.observacoes_gestor ?? ""} maxLength={500} className="campo" />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="botao-primario" disabled={pendente || !escolha}>{pendente ? "Salvando…" : "Salvar"}</button>
          {registro && (
            <button
              type="button"
              className="botao-secundario"
              disabled={removendo}
              onClick={() => iniciar(async () => { setEstadoRem(await removerPresenca(p, data)); setEscolha(""); })}
              title="Apagar o registro deste dia"
            >
              Limpar
            </button>
          )}
        </div>
      </div>
      {msg?.erro && <p role="alert" className="text-sm font-medium text-red-700">{msg.erro}</p>}
      {msg?.ok && <p role="status" className="text-sm font-medium text-emerald-700">{msg.ok}</p>}
    </form>
  );
}
