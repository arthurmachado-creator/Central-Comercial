"use client";

import { useActionState, useMemo, useState } from "react";
import { salvarTreinamento, type EstadoTreino } from "./actions";
import { Aviso } from "@/components/aviso";
import { ROTULO_FUNCAO, type Funcao } from "@/lib/rotulos";

export type PessoaTreino = { id: string; nome: string; funcao: Funcao; equipe_id: string | null; equipe: string | null };
export type ValoresTreino = {
  id: string; nome: string; tema: string | null; data: string; hora_inicio: string; hora_fim: string | null;
  responsavel_id: string | null; responsavel_nome: string | null; status: string; observacoes: string | null;
};

export function FormTreinamento({
  valores,
  pessoas,
  responsaveis,
  dataInicial,
}: {
  valores?: ValoresTreino;
  pessoas: PessoaTreino[];
  responsaveis: { id: string; nome: string }[];
  dataInicial: string;
}) {
  const [estado, acao, pendente] = useActionState<EstadoTreino, FormData>(salvarTreinamento, undefined);
  const novo = !valores;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [externo, setExterno] = useState(Boolean(valores?.responsavel_nome && !valores?.responsavel_id));
  const equipes = useMemo(() => [...new Map(pessoas.filter((p) => p.equipe_id).map((p) => [p.equipe_id!, p.equipe!])).entries()], [pessoas]);
  const funcoes = useMemo(() => [...new Set(pessoas.map((p) => p.funcao))], [pessoas]);
  const marcar = (ids: string[]) => setSel((s) => { const n = new Set(s); const todos = ids.every((i) => n.has(i)); ids.forEach((i) => (todos ? n.delete(i) : n.add(i))); return n; });

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {valores && <input type="hidden" name="id" value={valores.id} />}
      <div className="sm:col-span-2">
        <label htmlFor="nome" className="rotulo">Nome do treinamento *</label>
        <input id="nome" name="nome" defaultValue={valores?.nome} required minLength={3} maxLength={120} className="campo" placeholder="Ex.: Contorno de objeções de preço" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="tema" className="rotulo">Tema</label>
        <input id="tema" name="tema" defaultValue={valores?.tema ?? ""} maxLength={120} className="campo" placeholder="Ex.: Objeções, script de abordagem, produto do cliente" />
      </div>
      <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <div>
          <label htmlFor="data" className="rotulo">Data *</label>
          <input id="data" name="data" type="date" defaultValue={valores?.data ?? dataInicial} required className="campo" />
        </div>
        <div>
          <label htmlFor="hora_inicio" className="rotulo">Início *</label>
          <input id="hora_inicio" name="hora_inicio" type="time" defaultValue={valores?.hora_inicio ?? "09:00"} required className="campo" />
        </div>
        <div>
          <label htmlFor="hora_fim" className="rotulo">Término</label>
          <input id="hora_fim" name="hora_fim" type="time" defaultValue={valores?.hora_fim ?? ""} className="campo" />
        </div>
      </div>
      <div>
        <label htmlFor={externo ? "responsavel_nome" : "responsavel_id"} className="rotulo">Responsável *</label>
        {externo ? (
          <input id="responsavel_nome" name="responsavel_nome" defaultValue={valores?.responsavel_nome ?? ""} maxLength={120} className="campo" placeholder="Nome do instrutor convidado" />
        ) : (
          <select id="responsavel_id" name="responsavel_id" defaultValue={valores?.responsavel_id ?? ""} className="campo">
            <option value="">Escolha…</option>
            {responsaveis.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>
        )}
        <button type="button" onClick={() => setExterno((v) => !v)} className="mt-1 text-xs font-semibold text-marca-700 hover:underline">
          {externo ? "Escolher alguém do time" : "Instrutor de fora do time"}
        </button>
      </div>
      {!novo && (
        <div>
          <label htmlFor="status" className="rotulo">Situação</label>
          <select id="status" name="status" defaultValue={valores?.status} className="campo">
            <option value="planejado">Planejado</option>
            <option value="realizado">Realizado</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <label htmlFor="observacoes" className="rotulo">Observações</label>
        <textarea id="observacoes" name="observacoes" defaultValue={valores?.observacoes ?? ""} maxLength={1000} rows={3} className="campo" placeholder="Objetivo, material, link da sala…" />
      </div>

      {novo && (
        <fieldset className="sm:col-span-2">
          <legend className="rotulo">Participantes obrigatórios * <span className="normal-case tracking-normal text-slate-400">({sel.size} escolhidos)</span></legend>
          <div className="mb-2 flex flex-wrap gap-2">
            <button type="button" className="botao-secundario px-3 py-1 text-xs" onClick={() => marcar(pessoas.map((p) => p.id))}>Todos</button>
            {funcoes.map((f) => (
              <button key={f} type="button" className="botao-secundario px-3 py-1 text-xs" onClick={() => marcar(pessoas.filter((p) => p.funcao === f).map((p) => p.id))}>
                Todos os {ROTULO_FUNCAO[f]}s
              </button>
            ))}
            {equipes.map(([id, nome]) => (
              <button key={id} type="button" className="botao-secundario px-3 py-1 text-xs" onClick={() => marcar(pessoas.filter((p) => p.equipe_id === id).map((p) => p.id))}>
                Equipe {nome}
              </button>
            ))}
          </div>
          {pessoas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum colaborador ativo que você possa convocar.</p>
          ) : (
            <div className="grid max-h-72 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2 lg:grid-cols-3">
              {pessoas.map((p) => (
                <label key={p.id} className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${sel.has(p.id) ? "bg-marca-50" : "hover:bg-slate-50"}`}>
                  <input type="checkbox" name="participantes" value={p.id} checked={sel.has(p.id)} onChange={() => marcar([p.id])} className="h-4 w-4 accent-marca-600" />
                  <span className="min-w-0 truncate">{p.nome}<span className="text-xs text-slate-500"> · {ROTULO_FUNCAO[p.funcao]}</span></span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : novo ? "Criar treinamento" : "Salvar alterações"}</button>
      </div>
    </form>
  );
}
