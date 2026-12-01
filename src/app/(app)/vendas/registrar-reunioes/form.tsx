"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { desfazerLote, registrarReunioesLote, type EstadoLote } from "../reunioes-lote-actions";
import { Aviso } from "@/components/aviso";

type Pessoa = { id: string; nome: string; funcao: string; rotuloFuncao: string; operacoes: string[] };

const papelPadrao = (f: string) => (f === "inside_sales" ? "ambos" : f === "sdr" ? "sdr" : f === "sdr_closer" ? "sdr" : "closer");

export function FormReunioesLote({ pessoas, hoje, inicial }: { pessoas: Pessoa[]; hoje: string; inicial: string }) {
  const [estado, acao, pendente] = useActionState<EstadoLote, FormData>(registrarReunioesLote, undefined);
  const v = estado?.campos ?? {};
  const [pessoaId, setPessoaId] = useState(v.pessoa ?? inicial);
  const pessoa = pessoas.find((p) => p.id === pessoaId);
  const [papel, setPapel] = useState(v.papel ?? (pessoa ? papelPadrao(pessoa.funcao) : "closer"));
  const [chave, setChave] = useState(0);
  // Data controlada: depois de lançar, o formulário é limpo, mas a data escolhida continua (não volta para hoje)
  const [dia, setDia] = useState(v.data ?? hoje);
  const router = useRouter();
  const [desfazendo, iniciar] = useTransition();
  const [msgDesfazer, setMsgDesfazer] = useState<string | null>(null);

  // Depois de salvar: limpa as quantidades e atualiza a lista de lançamentos
  useEffect(() => {
    if (estado?.ok) { setChave((k) => k + 1); setMsgDesfazer(null); router.refresh(); }
  }, [estado, router]);

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div>
        <label htmlFor="pessoa" className="rotulo">Quem fez as reuniões *</label>
        <select
          id="pessoa"
          name="pessoa"
          value={pessoaId}
          onChange={(e) => { setPessoaId(e.target.value); const p = pessoas.find((x) => x.id === e.target.value); if (p) setPapel(papelPadrao(p.funcao)); }}
          className="campo"
        >
          <option value="">Escolha…</option>
          {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome} · {p.rotuloFuncao}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="data" className="rotulo">Dia *</label>
        <input id="data" name="data" type="date" max={hoje} value={dia} onChange={(e) => setDia(e.target.value)} className="campo" />
        {dia !== hoje && <p className="mt-1 text-xs font-semibold text-marca-600">Lançando para {dia.split("-").reverse().join("/")}, não para hoje.</p>}
      </div>

      <fieldset className="sm:col-span-2">
        <legend className="rotulo">Nessas reuniões a pessoa atuou como</legend>
        <input type="hidden" name="papel" value={papel} />
        <div className="flex flex-wrap gap-2">
          {[
            ["sdr", "SDR", "Conta no Painel dos SDRs (reuniões que ele marcou)."],
            ["closer", "Closer", "Conta em Vendas (reuniões que ele atendeu)."],
            ["ambos", "SDR e closer", "Marcou e atendeu (ex.: Inside Sales): conta nos dois."],
          ].map(([val, rot, desc]) => (
            <button
              key={val}
              type="button"
              aria-pressed={papel === val}
              onClick={() => setPapel(val)}
              className={`rounded-xl border px-4 py-2 text-left ${papel === val ? "border-marca-600 bg-marca-50" : "border-slate-300 hover:border-slate-500"}`}
            >
              <span className="block text-sm font-bold">{rot}</span>
              <span className="block text-xs text-slate-500">{desc}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div key={chave} className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
        {[
          ["realizadas", "Reuniões feitas", "Aconteceram"],
          ["no_show", "No-show", "Lead não apareceu"],
          ["canceladas", "Canceladas", "Opcional"],
          ["reagendadas", "Reagendadas", "Remarcadas para outro dia"],
        ].map(([nome, rot, dica]) => (
          <div key={nome}>
            <label htmlFor={nome} className="rotulo">{rot}</label>
            <input id={nome} name={nome} inputMode="numeric" defaultValue={estado?.ok ? "" : v[nome] ?? ""} placeholder="0" className="campo text-center font-display text-2xl" />
            <p className="mt-1 text-[11px] text-slate-500">{dica}</p>
          </div>
        ))}
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="operacao" className="rotulo">Operação (opcional)</label>
        <select key={pessoaId} id="operacao" name="operacao" defaultValue={v.operacao ?? ""} className="campo">
          <option value="">Sem operação</option>
          {(pessoa?.operacoes ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && !msgDesfazer && (
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Aviso tipo="sucesso">{estado.ok}</Aviso>
          {estado.loteId && (
            <button
              type="button"
              disabled={desfazendo}
              className="text-sm font-semibold text-slate-500 underline hover:text-red-600"
              onClick={() => iniciar(async () => { const r = await desfazerLote(estado.loteId!); setMsgDesfazer(r.erro ?? r.ok ?? null); router.refresh(); })}
            >
              Desfazer
            </button>
          )}
        </div>
      )}
      {msgDesfazer && <div className="sm:col-span-2"><Aviso tipo="sucesso">{msgDesfazer}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Lançando…" : "Lançar reuniões"}</button>
      </div>
    </form>
  );
}

/** Botão de desfazer um lançamento da lista */
export function DesfazerLote({ loteId }: { loteId: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();
  if (!confirmar) return <button type="button" onClick={() => setConfirmar(true)} className="text-xs font-semibold text-slate-500 hover:text-red-600">Desfazer</button>;
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pendente}
        onClick={() => iniciar(async () => { const r = await desfazerLote(loteId); if (r.erro) setErro(r.erro); else router.refresh(); })}
        className="rounded bg-red-500 px-2 py-0.5 text-xs font-bold text-tinta hover:bg-red-400"
      >
        {pendente ? "Apagando…" : "Confirmar"}
      </button>
      <button type="button" onClick={() => setConfirmar(false)} className="text-xs text-slate-500 hover:underline">Cancelar</button>
      {erro && <span role="alert" className="text-xs text-red-600">{erro}</span>}
    </span>
  );
}
