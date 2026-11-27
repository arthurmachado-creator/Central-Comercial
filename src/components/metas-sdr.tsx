"use client";

import { useState, useTransition } from "react";
import { salvarMetaSdr } from "@/app/(app)/metas/painel-actions";
import type { DadosMetasSdr } from "@/lib/metas-sdr";

const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const nomeDia = (iso: string) => DIAS[new Date(`${iso}T12:00:00`).getDay()];
const reun = (n: number) => `${n} ${n === 1 ? "reunião" : "reuniões"}`;

function Cartao({
  titulo, periodoTexto, prazo, realizado, meta, comparacao, ritmo, editavel, rotuloCampo, aoSalvar,
}: {
  titulo: string; periodoTexto: string; prazo: string; realizado: number; meta: number | null; comparacao: string | null;
  /** Fração do período já passada (0 a 1), para a marca de ritmo; null sem marca */
  ritmo: number | null;
  editavel: boolean; rotuloCampo: string; aoSalvar: (valor: string) => Promise<{ erro?: string; ok?: string } | undefined>;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(meta ? String(meta) : "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const pct = meta ? Math.round((realizado / meta) * 1000) / 10 : null;
  const esperado = meta && ritmo != null ? meta * ritmo : null;
  const r = meta ? (esperado ? realizado / esperado : realizado / meta) : null;
  const cor = r == null ? "bg-slate-400" : r >= 1 ? "bg-emerald-500" : r >= 0.7 ? "bg-amber-400" : "bg-red-500";
  const salvar = () =>
    iniciar(async () => {
      const res = await aoSalvar(valor);
      if (res?.erro) setErro(res.erro);
      else { setErro(null); setEditando(false); }
    });

  return (
    <section className="cartao border-l-4 border-l-marca-600 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="rotulo">{titulo}</p>
          <p className="text-xs text-slate-500">{periodoTexto} · {prazo}</p>
          <p className="mt-2 font-display text-3xl text-slate-900">
            {realizado}
            <span className="ml-2 align-middle font-sans text-base font-semibold text-slate-500">
              {meta ? `de ${meta} · ${String(pct).replace(".", ",")}%` : "sem meta definida"}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {reun(realizado)} feitas
            {meta && realizado < meta ? ` · faltam ${meta - realizado}` : ""}
            {meta && realizado >= meta ? " · meta batida!" : ""}
            {comparacao ? ` · ${comparacao}` : ""}
          </p>
        </div>
        {editavel && !editando && (
          <button type="button" className={meta ? "botao-secundario" : "botao-primario"} onClick={() => { setEditando(true); setErro(null); }}>
            {meta ? "Editar" : "Definir"} {rotuloCampo}
          </button>
        )}
        {editavel && editando && (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor={`m-${titulo}`} className="rotulo">Reuniões feitas</label>
              <input
                id={`m-${titulo}`}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && salvar()}
                inputMode="numeric"
                autoFocus
                className="campo w-28"
                placeholder="Ex.: 3"
              />
            </div>
            <button type="button" className="botao-primario" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="botao-secundario" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        )}
      </div>
      {meta && (
        <div className="relative mt-4">
          <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct ?? 0)} aria-label={titulo}>
            <div className={`h-full rounded-full transition-all ${cor}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
          </div>
          {ritmo != null && ritmo > 0 && ritmo < 1 && (
            <div className="absolute -top-1 h-5 w-0.5 bg-slate-900" style={{ left: `${ritmo * 100}%` }} title={`Esperado até hoje: ${Math.round(esperado ?? 0)}`} aria-hidden="true" />
          )}
        </div>
      )}
      {!meta && !editavel && <p className="mt-2 text-xs text-slate-500">O líder ainda não alinhou esta meta.</p>}
      {erro && <p role="alert" className="mt-2 text-sm text-red-700">{erro}</p>}
    </section>
  );
}

/** Metas semanal e diária do SDR (reuniões feitas, sem no-show). Só na visão individual do Painel dos SDRs. */
export function MetasSdr({ colaboradorId, nome, dados, editavel }: { colaboradorId: string; nome: string; dados: DadosMetasSdr; editavel: boolean }) {
  const { semana: s, dia: d } = dados;
  const restantes = 5 - s.diasPassados;
  const prazoSemana = s.encerrada ? "Semana encerrada" : restantes <= 0 ? "Último dia: vale até hoje às 23:59" : `Faltam ${restantes + 1} dias (até sexta às 23:59)`;
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      <Cartao
        titulo={`Meta da semana · ${nome}`}
        periodoTexto={`Segunda ${diaMes(s.segunda)} a sexta ${diaMes(s.sexta)}`}
        prazo={prazoSemana}
        realizado={s.realizado}
        meta={s.meta}
        comparacao={s.passada ? `semana passada: ${s.passada.realizado}${s.passada.meta ? ` de ${s.passada.meta}` : ""}` : null}
        ritmo={s.encerrada ? null : s.diasPassados / 5}
        editavel={editavel}
        rotuloCampo="meta semanal"
        aoSalvar={(v) => salvarMetaSdr(colaboradorId, "semanal", s.segunda, v)}
      />
      <Cartao
        titulo={`Meta do dia · ${nome}`}
        periodoTexto={d.ehHoje ? `Hoje, ${nomeDia(d.data)} ${diaMes(d.data)}` : `${nomeDia(d.data).charAt(0).toUpperCase()}${nomeDia(d.data).slice(1)} ${diaMes(d.data)}`}
        prazo={d.ehHoje ? "Vale até hoje às 23:59" : "Dia escolhido no filtro"}
        realizado={d.realizado}
        meta={d.meta}
        comparacao={d.anterior ? `${nomeDia(d.anterior.data)}: ${d.anterior.realizado}${d.anterior.meta ? ` de ${d.anterior.meta}` : ""}` : null}
        ritmo={null}
        editavel={editavel}
        rotuloCampo="meta do dia"
        aoSalvar={(v) => salvarMetaSdr(colaboradorId, "diaria", d.data, v)}
      />
    </div>
  );
}
