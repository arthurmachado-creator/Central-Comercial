"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DIAS_SEMANA, SELO_SITUACAO, fmtDiaMes } from "@/lib/semanal";
import { FormCartao, JanelaRito, Lapis, type DadosDia } from "./cartoes-semana";
import { JanelaDia, type Dia } from "./registro-dia";

/**
 * Rotina do dia: um dia por vez, do tamanho da área toda.
 * Passa para o lado com as setas, com os botões dos dias ou arrastando (celular).
 */
export function CarrosselDia({
  dias, observacoes, inicial, equipeId, equipeNome, semana, podeGerir, admin,
}: {
  dias: DadosDia[];
  observacoes: Dia[];
  inicial: number; // índice que abre primeiro (o dia de hoje)
  equipeId: string;
  equipeNome: string;
  semana: string;
  podeGerir: boolean;
  admin: boolean;
}) {
  const trilho = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(inicial);
  const [ritoAberto, setRitoAberto] = useState<number | null>(null);
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [editando, setEditando] = useState<number | null>(null);

  const irPara = useCallback((i: number, suave = true) => {
    const el = trilho.current;
    if (!el) return;
    const alvo = Math.max(0, Math.min(dias.length - 1, i));
    el.scrollTo({ left: alvo * el.clientWidth, behavior: suave ? "smooth" : "auto" });
    setAtual(alvo);
  }, [dias.length]);

  // Abre no dia de hoje, sem animação
  useEffect(() => {
    irPara(inicial, false);
  }, [inicial, irPara]);

  // Atualiza o dia ativo quando a pessoa arrasta
  function aoRolar() {
    const el = trilho.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== atual) setAtual(i);
  }

  const ritoAtual = dias.find((d) => d.dia === ritoAberto);
  const diaObs = observacoes.find((o) => o.data === diaAberto);

  return (
    <section aria-roledescription="carrossel" aria-label="Ritos da semana, um dia por vez">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => irPara(atual - 1)} disabled={atual === 0} className="botao-secundario px-3 disabled:opacity-30" aria-label="Dia anterior">‹</button>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Dias da semana">
          {dias.map((d, i) => {
            const [cls] = SELO_SITUACAO[d.situacao];
            return (
              <button
                key={d.dia}
                type="button"
                role="tab"
                aria-selected={i === atual}
                onClick={() => irPara(i)}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ${i === atual ? "bg-marca-600 text-tinta" : "bg-slate-50 text-slate-600 hover:text-slate-900"}`}
              >
                {DIAS_SEMANA[d.dia].slice(0, 3)} {fmtDiaMes(d.data)}
                <span className={`h-2 w-2 rounded-full ${cls === "selo-verde" ? "bg-emerald-500" : cls === "selo-vermelho" ? "bg-red-500" : cls === "selo-amarelo" ? "bg-amber-400" : "bg-slate-400"}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => irPara(atual + 1)} disabled={atual === dias.length - 1} className="botao-secundario px-3 disabled:opacity-30" aria-label="Próximo dia">›</button>
      </div>

      <div
        ref={trilho}
        onScroll={aoRolar}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {dias.map((d, i) => {
          const [cls, rot] = SELO_SITUACAO[d.situacao];
          const obs = observacoes.find((o) => o.data === d.data);
          const respondidos = d.registro ? d.modelo.campos.filter((c) => d.registro!.respostas[c.id]) : [];
          return (
            <div key={d.dia} className="w-full shrink-0 snap-center snap-always" role="tabpanel" aria-hidden={i !== atual} aria-label={`${DIAS_SEMANA[d.dia]} ${fmtDiaMes(d.data)}`}>
              <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
                <article className={`cartao flex flex-col p-6 ${d.situacao === "hoje" ? "border-amber-400" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-slate-500">{DIAS_SEMANA[d.dia]}, {fmtDiaMes(d.data)}</span>
                    <span className="flex items-center gap-1">
                      <span className={cls}>{rot}</span>
                      {admin && editando !== d.dia && (
                        <button type="button" onClick={() => setEditando(d.dia)} className="rounded-md p-1 text-slate-500 hover:bg-slate-50 hover:text-marca-600" aria-label={`Editar o card ${d.modelo.nome}`} title="Editar nome e descrição">
                          <Lapis />
                        </button>
                      )}
                    </span>
                  </div>
                  {editando === d.dia ? (
                    <FormCartao m={d.modelo} fechar={() => setEditando(null)} />
                  ) : (
                    <>
                      <h3 className="mt-2 font-display text-3xl uppercase leading-tight tracking-wide">{d.modelo.nome}</h3>
                      <p className="mt-2 text-slate-600">{d.modelo.objetivo}</p>
                      {d.registro ? (
                        <dl className="mt-4 space-y-2 rounded-lg bg-emerald-50 p-3 text-sm">
                          {respondidos.slice(0, 4).map((c) => (
                            <div key={c.id}>
                              <dt className="font-semibold text-slate-700">{c.rotulo}</dt>
                              <dd className="line-clamp-2 text-slate-900">{d.registro!.respostas[c.id]}</dd>
                            </div>
                          ))}
                          {d.registro.respostas.obs && (
                            <div><dt className="font-semibold text-slate-700">Observações</dt><dd className="line-clamp-2 text-slate-900">{d.registro.respostas.obs}</dd></div>
                          )}
                        </dl>
                      ) : (
                        d.modelo.guia.length > 0 && (
                          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                            {d.modelo.guia.map((p, k) => <li key={k}>{p}</li>)}
                          </ol>
                        )
                      )}
                      <div className="mt-auto flex flex-wrap gap-2 pt-5">
                        <button type="button" className="botao-primario" onClick={() => setRitoAberto(d.dia)}>
                          {d.registro ? "Abrir o rito" : podeGerir ? "Registrar o rito" : "Abrir o rito"}
                        </button>
                      </div>
                    </>
                  )}
                </article>

                <aside className="cartao flex flex-col p-5">
                  <h3 className="text-lg font-bold">Observação do dia</h3>
                  <p className="mt-2 flex-1 whitespace-pre-line text-sm text-slate-700">{obs?.observacao ?? "Sem observação neste dia."}</p>
                  {obs?.autor && <p className="mt-1 text-xs text-slate-500">por {obs.autor}</p>}
                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    {obs && (
                      <button type="button" className="botao-secundario px-3 py-1.5" onClick={() => setDiaAberto(obs.data)}>
                        {podeGerir ? (obs.observacao ? "Editar observação" : "Escrever observação") : "Abrir o dia"}
                      </button>
                    )}
                    <Link href={`/presenca?data=${d.data}`} className="botao-secundario px-3 py-1.5">Presença do dia</Link>
                    <Link href={`/reunioes?periodo=dia&data=${d.data}`} className="botao-secundario px-3 py-1.5">Reuniões do dia</Link>
                  </div>
                </aside>
              </div>
            </div>
          );
        })}
      </div>

      {ritoAtual && (
        <JanelaRito key={ritoAtual.dia} d={ritoAtual} equipeId={equipeId} equipeNome={equipeNome} semana={semana} podeGerir={podeGerir} admin={admin} fechar={() => setRitoAberto(null)} />
      )}
      {diaObs && <JanelaDia key={diaObs.data} dia={diaObs} equipeId={equipeId} podeGerir={podeGerir} fechar={() => setDiaAberto(null)} />}
    </section>
  );
}
