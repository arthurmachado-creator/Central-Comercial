"use client";

import { useState, useTransition } from "react";
import { salvarMetaSemanal } from "@/app/(app)/metas/painel-actions";
import type { DadosMetaSemanal } from "@/lib/meta-semanal";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Meta semanal de vendas do vendedor: vale de segunda a sexta 23:59 e recomeça toda segunda.
 * Aparece só na visão individual (Vendas filtrada pelo vendedor e no cadastro dele).
 */
export function MetaSemanal({
  colaboradorId, nome, dados, editavel, compacta = false,
}: { colaboradorId: string; nome: string; dados: DadosMetaSemanal; editavel: boolean; compacta?: boolean }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(dados.meta ? String(dados.meta).replace(".", ",") : "");
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [pendente, iniciar] = useTransition();

  const { meta, realizado } = dados;
  const pct = meta ? Math.round((realizado / meta) * 1000) / 10 : null;
  const esperado = meta && !dados.encerrada ? (meta * dados.diasPassados) / 5 : null;
  const ritmo = meta ? (esperado ? realizado / esperado : realizado / meta) : null;
  const cor = ritmo == null ? "bg-slate-400" : ritmo >= 1 ? "bg-emerald-500" : ritmo >= 0.7 ? "bg-amber-400" : "bg-red-500";
  const restantes = 5 - dados.diasPassados;
  const prazo = dados.encerrada
    ? "Semana encerrada"
    : restantes <= 0
      ? "Último dia: vale até hoje às 23:59"
      : `Faltam ${restantes + 1} dias (até sexta às 23:59)`;

  const salvar = () =>
    iniciar(async () => {
      const r = await salvarMetaSemanal(colaboradorId, dados.segunda, valor);
      setMsg(r);
      if (r?.ok) setEditando(false);
    });

  return (
    <section className={`cartao ${compacta ? "" : "mb-6"} border-l-4 border-l-marca-600 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="rotulo">Meta da semana · {nome}</p>
          <p className="text-xs text-slate-500">
            Segunda {diaMes(dados.segunda)} a sexta {diaMes(dados.sexta)} às 23:59 · {prazo}
          </p>
          <p className="mt-2 font-display text-3xl text-slate-900">
            {moeda(realizado)}
            <span className="ml-2 align-middle font-sans text-base font-semibold text-slate-500">
              {meta ? `de ${moeda(meta)} · ${String(pct).replace(".", ",")}%` : "sem meta nesta semana"}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {dados.vendas} {dados.vendas === 1 ? "venda" : "vendas"} na semana
            {meta && realizado < meta && !dados.encerrada ? ` · faltam ${moeda(meta - realizado)}` : ""}
            {meta && realizado >= meta ? " · meta batida!" : ""}
            {dados.passada ? ` · semana passada: ${moeda(dados.passada.realizado)}${dados.passada.meta ? ` de ${moeda(dados.passada.meta)}` : ""}` : ""}
          </p>
        </div>
        {editavel && !editando && (
          <button type="button" className={meta ? "botao-secundario" : "botao-primario"} onClick={() => { setEditando(true); setMsg(undefined); }}>
            {meta ? "Editar meta semanal" : "Definir meta semanal"}
          </button>
        )}
        {editavel && editando && (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor={`meta-semanal-${colaboradorId}`} className="rotulo">Meta desta semana (R$)</label>
              <input
                id={`meta-semanal-${colaboradorId}`}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && salvar()}
                inputMode="decimal"
                autoFocus
                className="campo w-40"
                placeholder="10.000,00"
              />
            </div>
            <button type="button" className="botao-primario" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="botao-secundario" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        )}
      </div>
      {meta && (
        <div className="relative mt-4">
          <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct ?? 0)} aria-label="Meta da semana">
            <div className={`h-full rounded-full transition-all ${cor}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
          </div>
          {esperado != null && dados.diasPassados > 0 && dados.diasPassados < 5 && (
            <div className="absolute -top-1 h-5 w-0.5 bg-slate-900" style={{ left: `${(dados.diasPassados / 5) * 100}%` }} title={`Esperado até hoje: ${moeda(esperado)}`} aria-hidden="true" />
          )}
        </div>
      )}
      {!meta && !editavel && <p className="mt-2 text-xs text-slate-500">O líder ainda não alinhou a meta desta semana.</p>}
      {msg?.erro && <p role="alert" className="mt-2 text-sm text-red-700">{msg.erro}</p>}
    </section>
  );
}
