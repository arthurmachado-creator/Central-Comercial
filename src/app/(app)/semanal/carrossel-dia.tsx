"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { marcarChamada } from "@/app/(app)/rotina/actions";
import { ROTULO_METRICA } from "@/lib/rotulos";
import { moeda, num, pct } from "@/lib/formato";
import { DIAS_SEMANA, SELO_SITUACAO, fmtDiaMes } from "@/lib/semanal";
import { SugestaoSemana, type SugestaoGuardada } from "./sugestao-semana";

export type DailyDia = {
  ritualId: string;
  nome: string;
  data: string;
  pessoas: { id: string; nome: string; status: "presente" | "atrasado" | "ausente" | "justificado" | null }[];
};
export type ResumoSemana = {
  metas: { nome: string; metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string }[];
  numeros: [string, string][];
  sugestao: SugestaoGuardada;
  sugestaoLiberada: boolean; // sexta ou depois
};

/** Lista de presença da daily do dia, editável por quem gere a equipe */
function ListaDaily({ d, podeGerir }: { d: DailyDia; podeGerir: boolean }) {
  const [marcas, setMarcas] = useState(() => Object.fromEntries(d.pessoas.map((p) => [p.id, p.status])));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const presentes = Object.values(marcas).filter((s) => s === "presente" || s === "atrasado").length;
  const marcar = (id: string, status: "presente" | "ausente") => {
    const anterior = marcas[id];
    const novo = anterior === status ? null : status;
    setMarcas((m) => ({ ...m, [id]: novo }));
    setErro(null);
    iniciar(async () => {
      const r = await marcarChamada(d.ritualId, d.data, id, novo);
      if (r?.erro) {
        setMarcas((m) => ({ ...m, [id]: anterior }));
        setErro(r.erro);
      }
    });
  };
  return (
    <section className="cartao mt-4 p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">Lista de presença · {d.nome}</h3>
        <span className="text-sm text-slate-500">{presentes} de {d.pessoas.length} compareceram{pendente ? " · salvando…" : ""}</span>
      </div>
      {d.pessoas.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma pessoa nesta equipe. Coloque as pessoas na equipe em Admin.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {d.pessoas.map((p) => {
            const s = marcas[p.id];
            const veio = s === "presente" || s === "atrasado";
            return (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <span className="min-w-0 truncate text-sm font-medium">{p.nome}</span>
                {podeGerir ? (
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      aria-pressed={veio}
                      onClick={() => marcar(p.id, "presente")}
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold ${veio ? "border-emerald-500 bg-emerald-500 text-tinta" : "border-slate-300 text-slate-600 hover:text-slate-900"}`}
                    >
                      Compareceu
                    </button>
                    <button
                      type="button"
                      aria-pressed={s === "ausente"}
                      onClick={() => marcar(p.id, "ausente")}
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold ${s === "ausente" ? "border-red-500 bg-red-500 text-tinta" : "border-slate-300 text-slate-600 hover:text-slate-900"}`}
                    >
                      Não compareceu
                    </button>
                  </span>
                ) : (
                  <span className={veio ? "selo-verde" : s === "ausente" ? "selo-vermelho" : "selo-cinza"}>
                    {veio ? "Compareceu" : s === "ausente" ? "Não compareceu" : s === "justificado" ? "Justificou" : "Sem marcação"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {erro && <p role="alert" className="mt-2 text-sm text-red-700">{erro}</p>}
      {podeGerir && <p className="mt-2 text-xs text-slate-500">Clique de novo no mesmo botão para desmarcar. É a mesma lista da Rotina do time e da tela Presença.</p>}
    </section>
  );
}

/** Sexta-feira: como foi cada dia da semana e o resultado das metas */
function ResumoSexta({ dias, resumo, equipeId, semana, podeGerir }: { dias: DadosDia[]; resumo: ResumoSemana; equipeId: string; semana: string; podeGerir: boolean }) {
  const fmt = (m: string, v: number) => (m === "faturamento" ? moeda(v) : num(Math.round(v * 10) / 10));
  const cor = (s: string) => (s === "verde" ? "emerald" : s === "amarelo" ? "amber" : "red");
  return (
    <>
    <section className="cartao mt-4 p-5">
      <h3 className="mb-3 font-display text-2xl uppercase tracking-wide">Como foi a semana</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="rotulo">Ritos da semana</h4>
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {dias.map((x) => {
              const [cls, rot] = SELO_SITUACAO[x.situacao];
              const primeira = x.registro ? x.modelo.campos.find((c) => x.registro!.respostas[c.id]) : null;
              return (
                <li key={x.dia} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{DIAS_SEMANA[x.dia]} · {x.modelo.nome}</span>
                    <span className={cls}>{rot}</span>
                  </div>
                  {primeira && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                      <span className="font-semibold">{primeira.rotulo}:</span> {x.registro!.respostas[primeira.id]}
                    </p>
                  )}
                  {x.registro?.respostas.obs && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">Obs.: {x.registro.respostas.obs}</p>}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {resumo.numeros.map(([t, v]) => (
              <div key={t} className="rounded-lg bg-slate-50 p-2">
                <p className="text-[11px] font-semibold uppercase text-slate-500">{t}</p>
                <p className="font-display text-xl">{v}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h4 className="rotulo">Metas da semana</h4>
          {resumo.metas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma meta valia para a equipe nesta semana.</p>
          ) : (
            <ul className="space-y-3">
              {resumo.metas.map((m, i) => (
                <li key={i}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-semibold">{m.nome}</span> <span className="text-slate-500">· {ROTULO_METRICA[m.metrica]}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                      <strong className="text-slate-900">{fmt(m.metrica, m.realizado)}</strong> de {fmt(m.metrica, m.meta)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 rounded bg-slate-100">
                      <div className={`h-full rounded ${cor(m.semaforo) === "emerald" ? "bg-emerald-500" : cor(m.semaforo) === "amber" ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${Math.min(100, m.atingimento)}%` }} />
                    </div>
                    <span className={`w-12 text-right text-xs font-bold ${cor(m.semaforo) === "emerald" ? "text-emerald-700" : cor(m.semaforo) === "amber" ? "text-amber-700" : "text-red-700"}`}>{pct(m.atingimento)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
    <SugestaoSemana equipeId={equipeId} semana={semana} inicial={resumo.sugestao} podeGerar={podeGerir} liberada={resumo.sugestaoLiberada} />
    </>
  );
}

import { FormCartao, JanelaRito, Lapis, type DadosDia } from "./cartoes-semana";
import { JanelaDia, type Dia } from "./registro-dia";

/**
 * Rotina do dia: um dia por vez, do tamanho da área toda.
 * Passa para o lado com as setas, com os botões dos dias ou arrastando (celular).
 */
export function CarrosselDia({
  dias, observacoes, inicial, equipeId, equipeNome, semana, podeGerir, admin, daily = {}, resumo = null,
}: {
  dias: DadosDia[];
  observacoes: Dia[];
  inicial: number; // índice que abre primeiro (o dia de hoje)
  equipeId: string;
  equipeNome: string;
  semana: string;
  podeGerir: boolean;
  admin: boolean;
  daily?: Record<number, DailyDia>;
  resumo?: ResumoSemana | null;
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
        className="flex items-start snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              {daily[d.dia] && <ListaDaily key={`${d.dia}-${d.data}`} d={daily[d.dia]} podeGerir={podeGerir} />}
              {d.dia === 5 && resumo && <ResumoSexta dias={dias} resumo={resumo} equipeId={equipeId} semana={semana} podeGerir={podeGerir} />}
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
