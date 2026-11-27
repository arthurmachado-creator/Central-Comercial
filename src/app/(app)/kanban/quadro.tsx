"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { criarCartao, excluirCartao, moverCartao, trazerPendentes, type EstadoKanban, type StatusKanban } from "./actions";
import { Aviso } from "@/components/aviso";

export type Cartao = { id: string; titulo: string; descricao: string | null; responsavelId: string | null; responsavel: string; status: StatusKanban; meu: boolean };

const COLUNAS: { id: StatusKanban; titulo: string; cor: string; vazio: string }[] = [
  { id: "a_cumprir", titulo: "A cumprir", cor: "border-t-slate-400", vazio: "Nada a cumprir." },
  { id: "andamento", titulo: "Em andamento", cor: "border-t-sky-500", vazio: "Nada em andamento." },
  { id: "cumprido", titulo: "Cumprido", cor: "border-t-emerald-500", vazio: "Nada cumprido ainda." },
  { id: "nao_cumprido", titulo: "Não cumprido", cor: "border-t-red-500", vazio: "Nada ficou para trás." },
];

/** Formulário de nova meta do dia (líder) */
export function NovaMeta({ data, pessoas }: { data: string; pessoas: { id: string; nome: string }[] }) {
  const [estado, acao, pendente] = useActionState<EstadoKanban, FormData>(criarCartao, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) form.current?.reset(); }, [estado]);
  return (
    <form ref={form} action={acao} className="cartao mb-6 grid gap-3 p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
      <input type="hidden" name="data" value={data} />
      <div>
        <label htmlFor="titulo" className="rotulo">Nova meta do dia</label>
        <input id="titulo" name="titulo" maxLength={120} className="campo" placeholder="Ex.: 120 prospecções no cliente Alfa" required />
      </div>
      <div>
        <label htmlFor="responsavel_id" className="rotulo">Responsável</label>
        <select id="responsavel_id" name="responsavel_id" className="campo" defaultValue="">
          <option value="">Time todo</option>
          {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </div>
      <button className="botao-primario" disabled={pendente}>{pendente ? "Criando…" : "Adicionar"}</button>
      <div className="sm:col-span-3">
        <label htmlFor="descricao" className="sr-only">Detalhes</label>
        <input id="descricao" name="descricao" maxLength={1000} className="campo" placeholder="Detalhes (opcional): como medir, prazo no dia, observação…" />
      </div>
      {estado?.erro && <div className="sm:col-span-3"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
    </form>
  );
}

/** Botão de trazer o que ficou pendente no dia útil anterior */
export function TrazerPendentes({ data }: { data: string }) {
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [pendente, iniciar] = useTransition();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" className="botao-secundario" disabled={pendente} onClick={() => iniciar(async () => setMsg(await trazerPendentes(data)))}>
        {pendente ? "Trazendo…" : "Trazer pendentes do dia anterior"}
      </button>
      {msg?.ok && <span className="text-xs text-emerald-400">{msg.ok}</span>}
      {msg?.erro && <span className="text-xs text-red-500">{msg.erro}</span>}
    </span>
  );
}

/** Quadro com as 4 colunas: arraste o cartão ou use o seletor dele para mudar de coluna */
export function Quadro({ cartoes, lider }: { cartoes: Cartao[]; lider: boolean }) {
  const [lista, setLista] = useState(cartoes);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<StatusKanban | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  useEffect(() => setLista(cartoes), [cartoes]);

  const podeMover = (c: Cartao) => lider || c.meu;
  const mover = (id: string, status: StatusKanban) => {
    const antes = lista;
    const c = lista.find((x) => x.id === id);
    if (!c || c.status === status) return;
    setLista((l) => [...l.filter((x) => x.id !== id), { ...c, status }]);
    iniciar(async () => {
      const r = await moverCartao(id, status);
      if (r.erro) { setErro(r.erro); setLista(antes); } else setErro(null);
    });
  };
  const excluir = (id: string) => {
    const antes = lista;
    setLista((l) => l.filter((x) => x.id !== id));
    iniciar(async () => {
      const r = await excluirCartao(id);
      if (r.erro) { setErro(r.erro); setLista(antes); }
    });
  };

  return (
    <>
      {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS.map((col) => {
          const itens = lista.filter((c) => c.status === col.id);
          return (
            <section
              key={col.id}
              onDragOver={(e) => { if (arrastando) { e.preventDefault(); setSobre(col.id); } }}
              onDragLeave={() => setSobre((s) => (s === col.id ? null : s))}
              onDrop={(e) => { e.preventDefault(); if (arrastando) mover(arrastando, col.id); setArrastando(null); setSobre(null); }}
              className={`cartao flex min-h-[220px] flex-col border-t-4 ${col.cor} p-3 transition ${sobre === col.id ? "ring-2 ring-marca-600" : ""}`}
              aria-label={col.titulo}
            >
              <h2 className="mb-3 flex items-center justify-between font-display text-lg uppercase tracking-wide">
                {col.titulo}
                <span className="rounded-full bg-slate-100 px-2 font-sans text-xs font-bold text-slate-600">{itens.length}</span>
              </h2>
              <ul className="flex flex-1 flex-col gap-2">
                {itens.length === 0 && <li className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">{col.vazio}</li>}
                {itens.map((c) => (
                  <li
                    key={c.id}
                    draggable={podeMover(c)}
                    onDragStart={() => setArrastando(c.id)}
                    onDragEnd={() => { setArrastando(null); setSobre(null); }}
                    className={`rounded-lg border border-slate-200 bg-slate-50 p-3 ${podeMover(c) ? "cursor-grab active:cursor-grabbing" : ""} ${arrastando === c.id ? "opacity-50" : ""}`}
                  >
                    <p className={`text-sm font-bold ${c.status === "cumprido" ? "text-emerald-400" : c.status === "nao_cumprido" ? "text-red-400" : "text-slate-900"}`}>{c.titulo}</p>
                    {c.descricao && <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{c.descricao}</p>}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className={c.responsavelId ? "selo-azul" : "selo-cinza"}>{c.responsavel}</span>
                      <span className="flex items-center gap-2">
                        {podeMover(c) && (
                          <select
                            aria-label={`Mover "${c.titulo}"`}
                            value={c.status}
                            onChange={(e) => mover(c.id, e.target.value as StatusKanban)}
                            className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-xs"
                          >
                            {COLUNAS.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
                          </select>
                        )}
                        {lider && (
                          <button type="button" onClick={() => excluir(c.id)} className="text-xs font-semibold text-slate-500 hover:text-red-600" aria-label={`Excluir "${c.titulo}"`}>
                            ✕
                          </button>
                        )}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
