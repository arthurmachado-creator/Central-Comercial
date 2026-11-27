"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarAtividade, excluirAtividade, type EstadoAtividade } from "./actions";

const CAMPOS = [
  { k: "prospeccoes", l: "Prospecções" },
  { k: "ligacoes", l: "Ligações" },
  { k: "ligacoes_atendidas", l: "Atendidas" },
  { k: "whatsapp", l: "WhatsApp" },
  { k: "email", l: "E-mail" },
  { k: "linkedin", l: "LinkedIn" },
  { k: "mensagens", l: "Outras mensagens" },
  { k: "contatos_efetivos", l: "Contatos efetivos" },
  { k: "leads_trabalhados", l: "Leads trabalhados" },
  { k: "leads_qualificados", l: "Qualificados" },
] as const;

export type Atividade = {
  id: string; cliente_id: string | null; observacoes: string | null;
} & Record<(typeof CAMPOS)[number]["k"], number>;

export function LinhaAtividade({
  colaboradorId,
  data,
  clientes,
  atividade,
  podeExcluir,
}: {
  colaboradorId: string;
  data: string;
  clientes: { id: string; nome: string }[];
  atividade?: Atividade;
  podeExcluir: boolean;
}) {
  const [estado, acao, pendente] = useActionState<EstadoAtividade, FormData>(salvarAtividade, undefined);
  const [ex, setEx] = useState<EstadoAtividade>();
  const [excluindo, iniciar] = useTransition();
  const novo = !atividade;
  const p = atividade?.id ?? `novo-${colaboradorId}`;
  const msg = ex ?? estado;

  return (
    <form action={acao} key={novo ? estado?.salvoEm ?? "n" : p} className={`grid gap-3 p-3 ${novo ? "rounded-lg border border-dashed border-slate-300" : ""}`}>
      {atividade && <input type="hidden" name="id" value={atividade.id} />}
      <input type="hidden" name="colaborador_id" value={colaboradorId} />
      <input type="hidden" name="data" value={data} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6">
        <div className="col-span-2 sm:col-span-4 xl:col-span-1">
          <label htmlFor={`cli-${p}`} className="rotulo">Cliente</label>
          <select id={`cli-${p}`} name="cliente_id" defaultValue={atividade?.cliente_id ?? ""} className="campo">
            <option value="">Geral / sem cliente</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        {CAMPOS.map((c) => (
          <div key={c.k}>
            <label htmlFor={`${c.k}-${p}`} className="rotulo truncate" title={c.l}>{c.l}</label>
            <input id={`${c.k}-${p}`} name={c.k} type="number" inputMode="numeric" min={0} max={5000} defaultValue={atividade ? atividade[c.k] || "" : ""} className="campo" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input name="observacoes" defaultValue={atividade?.observacoes ?? ""} maxLength={300} placeholder="Observação (opcional)" aria-label="Observação" className="campo min-w-[200px] flex-1" />
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : novo ? "Lançar" : "Salvar"}</button>
        {atividade && podeExcluir && (
          <button type="button" className="botao-secundario" disabled={excluindo} onClick={() => iniciar(async () => setEx(await excluirAtividade(atividade.id)))}>
            Excluir
          </button>
        )}
      </div>
      {msg?.erro && <p role="alert" className="text-sm font-medium text-red-700">{msg.erro}</p>}
      {msg?.ok && !msg.erro && <p role="status" className="text-sm font-medium text-emerald-700">{msg.ok}</p>}
    </form>
  );
}
