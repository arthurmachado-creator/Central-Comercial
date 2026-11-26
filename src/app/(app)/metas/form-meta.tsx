"use client";

import { useActionState, useState, useTransition } from "react";
import { criarMeta, alterarValor, encerrarMeta, excluirMeta, type EstadoMeta } from "./actions";
import { Aviso } from "@/components/aviso";
import { FUNCOES, ROTULO_FUNCAO, ROTULO_METRICA } from "@/lib/rotulos";

type Op = { id: string; nome: string };

export function FormNovaMeta({ equipes, pessoas, inicio }: { equipes: Op[]; pessoas: Op[]; inicio: string }) {
  const [estado, acao, pendente] = useActionState<EstadoMeta, FormData>(criarMeta, undefined);
  const [escopo, setEscopo] = useState("funcao");
  const [metrica, setMetrica] = useState("prospeccoes");
  return (
    <form action={acao} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" noValidate>
      <div>
        <label htmlFor="escopo" className="rotulo">Para quem</label>
        <select id="escopo" name="escopo" value={escopo} onChange={(e) => setEscopo(e.target.value)} className="campo">
          <option value="funcao">Uma função (ex.: todos os SDRs)</option>
          <option value="equipe">Uma equipe</option>
          <option value="individual">Uma pessoa</option>
          <option value="geral">Todo o time</option>
        </select>
      </div>
      {(escopo === "funcao" || escopo === "equipe") && (
        <div>
          <label htmlFor="funcao" className="rotulo">Função{escopo === "equipe" ? " (opcional)" : ""}</label>
          <select id="funcao" name="funcao" defaultValue={escopo === "funcao" ? "sdr" : ""} className="campo">
            {escopo === "equipe" && <option value="">Todas da equipe</option>}
            {FUNCOES.filter((f) => f !== "gestor" && f !== "supervisor").map((f) => <option key={f} value={f}>{ROTULO_FUNCAO[f]}</option>)}
          </select>
        </div>
      )}
      {escopo === "equipe" && (
        <div>
          <label htmlFor="equipe_id" className="rotulo">Equipe</label>
          <select id="equipe_id" name="equipe_id" className="campo">
            <option value="">Escolha…</option>
            {equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </div>
      )}
      {escopo === "individual" && (
        <div>
          <label htmlFor="colaborador_id" className="rotulo">Colaborador</label>
          <select id="colaborador_id" name="colaborador_id" className="campo">
            <option value="">Escolha…</option>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="metrica" className="rotulo">Métrica</label>
        <select id="metrica" name="metrica" value={metrica} onChange={(e) => setMetrica(e.target.value)} className="campo">
          {Object.entries(ROTULO_METRICA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="periodo" className="rotulo">Período</label>
        <select id="periodo" name="periodo" defaultValue="diaria" className="campo">
          <option value="diaria">Por dia</option>
          <option value="semanal">Por semana</option>
          <option value="mensal">Por mês</option>
        </select>
      </div>
      <div>
        <label htmlFor="valor" className="rotulo">Valor da meta{metrica === "faturamento" ? " (R$)" : ""}</label>
        <input id="valor" name="valor" inputMode={metrica === "faturamento" ? "decimal" : "numeric"} required className="campo" placeholder={metrica === "faturamento" ? "50.000,00" : "100"} />
      </div>
      <div>
        <label htmlFor="vigencia_inicio" className="rotulo">Vale a partir de</label>
        <input id="vigencia_inicio" name="vigencia_inicio" type="date" defaultValue={inicio} required className="campo" />
      </div>
      <div>
        <label htmlFor="vigencia_fim" className="rotulo">Até (opcional)</label>
        <input id="vigencia_fim" name="vigencia_fim" type="date" className="campo" />
      </div>
      {estado?.erro && <div className="sm:col-span-2 lg:col-span-4"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2 lg:col-span-4"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
      <div className="sm:col-span-2 lg:col-span-4"><button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : "Criar meta"}</button></div>
    </form>
  );
}

export function AcoesMeta({ id, valor, faturamento, vigente }: { id: string; valor: number; faturamento: boolean; vigente: boolean }) {
  const [estado, acao, pendente] = useActionState<EstadoMeta, FormData>(alterarValor, undefined);
  const [outra, setOutra] = useState<EstadoMeta>();
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const msg = outra ?? estado;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <form action={acao} className="flex items-center gap-1">
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`v-${id}`} className="sr-only">Valor</label>
        <input id={`v-${id}`} name="valor" defaultValue={faturamento ? String(valor).replace(".", ",") : String(valor)} inputMode="decimal" className="campo w-28 py-1.5 text-right" />
        <button className="botao-secundario px-3 py-1.5" disabled={pendente}>Salvar</button>
      </form>
      {vigente && (
        <button type="button" className="botao-secundario px-3 py-1.5" disabled={ocupado} onClick={() => iniciar(async () => setOutra(await encerrarMeta(id)))} title="Para de valer a partir de hoje e mantém o histórico">
          Encerrar
        </button>
      )}
      {!confirmar ? (
        <button type="button" className="px-2 text-xs font-semibold text-red-700 hover:underline" onClick={() => setConfirmar(true)}>Excluir</button>
      ) : (
        <>
          <button type="button" className="botao-perigo px-3 py-1.5" disabled={ocupado} onClick={() => iniciar(async () => { setOutra(await excluirMeta(id)); setConfirmar(false); })}>Confirmar</button>
          <button type="button" className="px-2 text-xs text-slate-500" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      )}
      {msg?.erro && <span role="alert" className="w-full text-right text-xs text-red-700">{msg.erro}</span>}
      {msg?.ok && !msg.erro && <span role="status" className="w-full text-right text-xs text-emerald-700">{msg.ok}</span>}
    </div>
  );
}
