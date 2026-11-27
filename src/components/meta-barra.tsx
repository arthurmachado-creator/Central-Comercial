"use client";

import { useState, useTransition } from "react";
import { salvarMetaIndividual, salvarMetaTime } from "@/app/(app)/metas/painel-actions";

const fmtNum = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const fmtMoeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/**
 * Barra de meta do painel: realizado contra a meta do período, com edição para o gestor.
 * A meta é guardada por mês e proporcionalizada para semana e dia.
 */
export function MetaBarra({
  titulo,
  explicacao,
  realizado,
  metaPeriodo,
  metaMensal,
  esperado = null,
  moeda = false,
  editavel,
  alvo,
}: {
  titulo: string;
  explicacao: string;
  realizado: number;
  metaPeriodo: number | null;
  metaMensal: number | null;
  /** Quanto já deveria ter sido feito até hoje (marca na barra); null quando o período já acabou */
  esperado?: number | null;
  moeda?: boolean;
  editavel: boolean;
  alvo: { tipo: "time"; chave: "sdr_reunioes_feitas" | "vendas_faturamento" } | { tipo: "individual"; colaboradorId: string; metrica: "faturamento" | "reunioes_realizadas" };
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(metaMensal ? String(metaMensal).replace(".", ",") : "");
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [pendente, iniciar] = useTransition();
  const fmt = moeda ? fmtMoeda : fmtNum;
  const pctReal = metaPeriodo ? Math.round((realizado / metaPeriodo) * 1000) / 10 : null;
  // A cor compara com o ritmo esperado até hoje (se houver); senão, com a meta cheia
  const ritmo = esperado && esperado > 0 ? realizado / esperado : metaPeriodo ? realizado / metaPeriodo : null;
  const cor = ritmo == null ? "bg-slate-400" : ritmo >= 1 ? "bg-emerald-500" : ritmo >= 0.7 ? "bg-amber-400" : "bg-red-500";
  const posEsperado = esperado && metaPeriodo ? Math.min(100, (esperado / metaPeriodo) * 100) : null;

  const salvar = () =>
    iniciar(async () => {
      const r = alvo.tipo === "time" ? await salvarMetaTime(alvo.chave, valor) : await salvarMetaIndividual(alvo.colaboradorId, alvo.metrica, valor);
      setMsg(r);
      if (r?.ok) setEditando(false);
    });

  return (
    <section className="cartao mb-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="rotulo">{titulo}</p>
          <p className="font-display text-4xl text-slate-900">
            {fmt(realizado)}
            <span className="ml-2 align-middle font-sans text-base font-semibold text-slate-500">
              {metaPeriodo ? `de ${fmt(metaPeriodo)} · ${String(pctReal).replace(".", ",")}%` : "sem meta definida"}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {explicacao}
            {esperado && metaPeriodo ? ` Esperado até hoje: ${fmt(esperado)}.` : ""}
            {metaMensal && metaPeriodo !== metaMensal ? ` Meta mensal: ${fmt(metaMensal)}.` : ""}
          </p>
        </div>
        {editavel && !editando && (
          <button type="button" className="botao-secundario" onClick={() => setEditando(true)}>
            {metaMensal ? "Editar meta" : "Definir meta"}
          </button>
        )}
        {editavel && editando && (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor={`meta-${titulo}`} className="rotulo">Meta por mês{moeda ? " (R$)" : ""}</label>
              <input
                id={`meta-${titulo}`}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && salvar()}
                inputMode="decimal"
                autoFocus
                className="campo w-40"
                placeholder={moeda ? "50.000,00" : "60"}
              />
            </div>
            <button type="button" className="botao-primario" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="botao-secundario" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        )}
      </div>
      <div className="relative mt-4">
        <div className="h-4 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pctReal ?? 0)} aria-label={titulo}>
          <div className={`h-full rounded-full transition-all ${cor}`} style={{ width: `${Math.min(100, pctReal ?? 0)}%` }} />
        </div>
        {posEsperado != null && posEsperado < 100 && (
          <div className="absolute -top-1 h-6 w-0.5 bg-slate-900" style={{ left: `${posEsperado}%` }} title={`Esperado até hoje: ${fmt(esperado!)}`} aria-hidden="true" />
        )}
      </div>
      {posEsperado != null && posEsperado < 100 && <p className="mt-1 text-[11px] text-slate-500">A marca na barra mostra onde deveria estar até hoje.</p>}
      {msg?.erro && <p role="alert" className="mt-2 text-sm text-red-700">{msg.erro}</p>}
    </section>
  );
}
