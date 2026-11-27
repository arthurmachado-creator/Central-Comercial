"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { salvarRito, apagarRito, editarModelo, editarCartao, type EstadoSemanal } from "./actions";
import { Aviso } from "@/components/aviso";
import { DIAS_SEMANA, SELO_SITUACAO, fmtDiaMes, type ModeloRito, type RegistroRito, type SituacaoRito } from "@/lib/semanal";

/** Chave das observações livres do rito dentro das respostas */
const OBS = "obs";

export type Contexto = { titulo: string; texto?: string; itens?: string[]; link?: { href: string; rotulo: string } };
export type DadosDia = {
  dia: number;
  data: string;
  dataCurta: string;
  modelo: ModeloRito;
  registro: RegistroRito | null;
  situacao: SituacaoRito;
  contexto: Contexto[];
  sugestoes: Record<string, string>; // campos pré-preenchidos (ex.: kick-off com o plano da sexta)
  detalheCard?: string;
  autor?: string | null;
};

export function Lapis() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25Zm17.7-10.2a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z" />
    </svg>
  );
}

function FormModelo({ m, aoSalvar }: { m: ModeloRito; aoSalvar: () => void }) {
  const [estado, acao, pendente] = useActionState<EstadoSemanal, FormData>(editarModelo, undefined);
  useEffect(() => {
    if (estado?.ok) aoSalvar();
  }, [estado, aoSalvar]);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-xl border border-marca-600/50 bg-marca-50 p-4">
      <input type="hidden" name="dia_semana" value={m.dia_semana} />
      <p className="text-xs font-bold uppercase tracking-wide text-marca-700">Editando o rito · vale para todas as equipes</p>
      <div>
        <label htmlFor={`nome-${m.dia_semana}`} className="rotulo">Nome do rito</label>
        <input id={`nome-${m.dia_semana}`} name="nome" defaultValue={m.nome} required maxLength={60} className="campo" />
      </div>
      <div>
        <label htmlFor={`obj-${m.dia_semana}`} className="rotulo">Descrição (aparece no card)</label>
        <textarea id={`obj-${m.dia_semana}`} name="objetivo" defaultValue={m.objetivo} rows={2} maxLength={300} className="campo" />
      </div>
      <div>
        <label htmlFor={`guia-${m.dia_semana}`} className="rotulo">Como fazer este rito · um passo por linha</label>
        <textarea id={`guia-${m.dia_semana}`} name="guia" defaultValue={m.guia.join("\n")} rows={4} className="campo" />
      </div>
      <div>
        <label htmlFor={`campos-${m.dia_semana}`} className="rotulo">O que o gestor preenche · um campo por linha</label>
        <textarea id={`campos-${m.dia_semana}`} name="campos" defaultValue={m.campos.map((c) => c.rotulo).join("\n")} rows={5} className="campo" />
        <p className="mt-1 text-xs text-slate-500">A ordem importa: a resposta antiga do 1º campo continua no 1º campo. Para trocar um campo, reescreva a linha no mesmo lugar.</p>
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      <div className="flex gap-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : "Salvar rito"}</button>
        <button type="button" className="botao-secundario" onClick={aoSalvar}>Cancelar</button>
      </div>
    </form>
  );
}

/** Edição rápida no próprio card: nome e descrição */
export function FormCartao({ m, fechar }: { m: ModeloRito; fechar: () => void }) {
  const [estado, acao, pendente] = useActionState<EstadoSemanal, FormData>(editarCartao, undefined);
  useEffect(() => {
    if (estado?.ok) fechar();
  }, [estado, fechar]);
  return (
    <form action={acao} className="mt-2 flex flex-1 flex-col gap-2">
      <input type="hidden" name="dia_semana" value={m.dia_semana} />
      <label htmlFor={`card-nome-${m.dia_semana}`} className="sr-only">Nome do rito</label>
      <input id={`card-nome-${m.dia_semana}`} name="nome" defaultValue={m.nome} required maxLength={60} autoFocus className="campo py-1.5 font-bold" />
      <label htmlFor={`card-obj-${m.dia_semana}`} className="sr-only">Descrição do card</label>
      <textarea id={`card-obj-${m.dia_semana}`} name="objetivo" defaultValue={m.objetivo} rows={4} maxLength={300} className="campo py-1.5 text-sm" />
      {estado?.erro && <p role="alert" className="text-xs text-red-700">{estado.erro}</p>}
      <div className="mt-auto flex gap-2 pt-2">
        <button className="botao-primario px-3 py-1.5" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="botao-secundario px-3 py-1.5" onClick={fechar}>Cancelar</button>
      </div>
    </form>
  );
}

function FormRito({ d, equipeId, semana, aoSalvar }: { d: DadosDia; equipeId: string; semana: string; aoSalvar: () => void }) {
  const [estado, acao, pendente] = useActionState<EstadoSemanal, FormData>(salvarRito, undefined);
  useEffect(() => {
    if (estado?.ok) aoSalvar();
  }, [estado, aoSalvar]);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input type="hidden" name="equipe_id" value={equipeId} />
      <input type="hidden" name="semana" value={semana} />
      <input type="hidden" name="dia_semana" value={d.dia} />
      {d.modelo.campos.map((c) => (
        <div key={c.id}>
          <label htmlFor={`${d.dia}-${c.id}`} className="rotulo normal-case tracking-normal text-slate-700">{c.rotulo}</label>
          <textarea
            id={`${d.dia}-${c.id}`}
            name={`campo_${c.id}`}
            defaultValue={d.registro?.respostas[c.id] ?? d.sugestoes[c.id] ?? ""}
            rows={2}
            maxLength={2000}
            className="campo"
          />
        </div>
      ))}
      <div className="border-t border-slate-200 pt-3">
        <label htmlFor={`${d.dia}-${OBS}`} className="rotulo normal-case tracking-normal text-slate-700">Observações</label>
        <textarea
          id={`${d.dia}-${OBS}`}
          name={`campo_${OBS}`}
          defaultValue={d.registro?.respostas[OBS] ?? ""}
          rows={3}
          maxLength={2000}
          className="campo"
          placeholder="Anotações livres sobre este rito: quem participou, clima do time, o que chamou atenção."
        />
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      <div>
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : d.registro ? "Salvar alterações" : "Registrar rito"}</button>
      </div>
    </form>
  );
}

export function JanelaRito({
  d, equipeId, equipeNome, semana, podeGerir, admin, fechar,
}: { d: DadosDia; equipeId: string; equipeNome: string; semana: string; podeGerir: boolean; admin: boolean; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [editandoModelo, setEditandoModelo] = useState(false);
  const [editandoRegistro, setEditandoRegistro] = useState(!d.registro);
  const [apagando, iniciar] = useTransition();
  const [msg, setMsg] = useState<EstadoSemanal>();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [cls, rot] = SELO_SITUACAO[d.situacao];
  const respondidos = d.registro ? d.modelo.campos.filter((c) => d.registro!.respostas[c.id]) : [];

  return (
    <dialog
      ref={ref}
      onClose={fechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-auto max-h-[92dvh] w-[min(760px,94vw)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-black/70"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{DIAS_SEMANA[d.dia]} · {d.modelo.nome}</h2>
            <p className="text-sm text-slate-500">{d.modelo.objetivo} {equipeNome}, {d.dataCurta}.</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {admin && !editandoModelo && (
              <button type="button" onClick={() => setEditandoModelo(true)} className="rounded-md p-2 text-slate-500 hover:bg-slate-50 hover:text-marca-600" title="Editar este rito (administrador)" aria-label="Editar este rito">
                <Lapis />
              </button>
            )}
            <button type="button" onClick={() => ref.current?.close()} className="rounded-md p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900" aria-label="Fechar">✕</button>
          </div>
        </div>
        <div><span className={cls}>{rot}</span></div>

        {editandoModelo ? (
          <FormModelo m={d.modelo} aoSalvar={() => setEditandoModelo(false)} />
        ) : (
          d.modelo.guia.length > 0 && (
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-2 font-bold">Como fazer este rito</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-800">
                {d.modelo.guia.map((p, i) => <li key={i}>{p}</li>)}
              </ol>
            </section>
          )
        )}

        {d.contexto.map((c) => (
          <section key={c.titulo} className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-1 font-bold">{c.titulo}</h3>
            {c.texto && <p className="text-sm text-slate-700">{c.texto}{c.link && <> <Link href={c.link.href} className="font-semibold text-slate-900 underline hover:text-marca-600">{c.link.rotulo}</Link></>}</p>}
            {c.itens && (
              <ul className="mt-1 space-y-1 text-sm text-slate-800">
                {c.itens.map((t, i) => <li key={i} className="whitespace-pre-line">{t}</li>)}
              </ul>
            )}
            {!c.texto && c.link && <Link href={c.link.href} className="mt-1 inline-block text-sm font-semibold underline hover:text-marca-600">{c.link.rotulo}</Link>}
          </section>
        ))}

        {d.registro && !editandoRegistro ? (
          <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Registro do rito</h3>
              <span className="text-xs text-slate-500">{d.autor ? `por ${d.autor} · ` : ""}{new Date(d.registro.atualizado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
            <dl className="space-y-3 text-sm">
              {respondidos.map((c) => (
                <div key={c.id}>
                  <dt className="font-semibold text-slate-700">{c.rotulo}</dt>
                  <dd className="whitespace-pre-line text-slate-900">{d.registro!.respostas[c.id]}</dd>
                </div>
              ))}
              {d.registro.respostas[OBS] && (
                <div className="border-t border-emerald-200 pt-3">
                  <dt className="font-semibold text-slate-700">Observações</dt>
                  <dd className="whitespace-pre-line text-slate-900">{d.registro.respostas[OBS]}</dd>
                </div>
              )}
            </dl>
            {podeGerir && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="botao-secundario" onClick={() => setEditandoRegistro(true)}>Editar registro</button>
                <button type="button" className="botao-secundario" disabled={apagando} onClick={() => iniciar(async () => setMsg(await apagarRito(equipeId, semana, d.dia)))}>Desfazer registro</button>
              </div>
            )}
            {msg?.erro && <p role="alert" className="mt-2 text-sm text-red-700">{msg.erro}</p>}
          </section>
        ) : podeGerir ? (
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 font-bold">{d.registro ? "Editar registro" : "Registrar o rito"}</h3>
            <FormRito d={d} equipeId={equipeId} semana={semana} aoSalvar={() => setEditandoRegistro(false)} />
          </section>
        ) : (
          <div className="text-sm text-slate-600">
            <p>Este rito ainda não foi registrado. O gestor preenche:</p>
            <ul className="mt-1 list-disc pl-5 text-slate-900">
              {d.modelo.campos.map((c) => <li key={c.id}>{c.rotulo}</li>)}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {podeGerir ? (
            <Link href={`/semanal?aba=decisoes&equipe=${equipeId}&rito=${d.dia}`} className="text-sm font-semibold text-slate-500 underline hover:text-marca-600">Registrar uma decisão deste rito</Link>
          ) : <span />}
          <button type="button" className="botao-secundario" onClick={() => ref.current?.close()}>Fechar</button>
        </div>
      </div>
    </dialog>
  );
}

export function CartoesSemana({
  dias, equipeId, equipeNome, semana, podeGerir, admin, unico = false,
}: { dias: DadosDia[]; equipeId: string; equipeNome: string; semana: string; podeGerir: boolean; admin: boolean; unico?: boolean }) {
  const [aberto, setAberto] = useState<number | null>(null);
  const [editando, setEditando] = useState<number | null>(null);
  const atual = dias.find((d) => d.dia === aberto);
  return (
    <>
      <div className={unico ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"}>
        {dias.map((d) => {
          const [cls, rot] = SELO_SITUACAO[d.situacao];
          const temObs = Boolean(d.registro?.respostas[OBS]);
          return (
            <article key={d.dia} className={`cartao flex min-h-[220px] flex-col p-4 ${d.situacao === "hoje" ? "border-amber-400" : ""} ${editando === d.dia ? "border-marca-600" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs text-slate-500">{DIAS_SEMANA[d.dia]}, {fmtDiaMes(d.data)}</span>
                <span className="flex items-center gap-1">
                  <span className={cls}>{rot}</span>
                  {admin && editando !== d.dia && (
                    <button
                      type="button"
                      onClick={() => setEditando(d.dia)}
                      className="rounded-md p-1 text-slate-500 hover:bg-slate-50 hover:text-marca-600"
                      title="Editar nome e descrição deste card"
                      aria-label={`Editar o card ${d.modelo.nome}`}
                    >
                      <Lapis />
                    </button>
                  )}
                </span>
              </div>
              {editando === d.dia ? (
                <FormCartao m={d.modelo} fechar={() => setEditando(null)} />
              ) : (
                <>
                  <h3 className="mt-2 text-lg font-bold leading-snug">{d.modelo.nome}</h3>
                  <p className="mt-2 text-sm text-slate-500">{d.modelo.objetivo}</p>
                  {d.detalheCard && <p className="mt-2 text-xs text-slate-500">{d.detalheCard}</p>}
                  {temObs && (
                    <p className="mt-2 line-clamp-2 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700" title={d.registro!.respostas[OBS]}>
                      <span className="font-semibold">Obs.:</span> {d.registro!.respostas[OBS]}
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    <button type="button" className="botao-secundario px-4" onClick={() => setAberto(d.dia)}>Abrir</button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
      {atual && (
        <JanelaRito
          key={atual.dia}
          d={atual}
          equipeId={equipeId}
          equipeNome={equipeNome}
          semana={semana}
          podeGerir={podeGerir}
          admin={admin}
          fechar={() => setAberto(null)}
        />
      )}
    </>
  );
}
