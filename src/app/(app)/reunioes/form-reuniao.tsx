"use client";

import { useActionState } from "react";
import { salvarReuniao, type EstadoReuniao } from "./actions";
import { Aviso } from "@/components/aviso";

type Op = { id: string; nome: string };
export type ValoresReuniao = {
  id?: string; lead_nome?: string; empresa?: string | null; lead_email?: string | null; lead_telefone?: string | null;
  cliente_id?: string | null; sdr_id?: string | null; closer_id?: string | null; data?: string; hora?: string; observacoes?: string | null;
};

export function FormReuniao({ valores, sdrs, vendedores, clientes }: { valores: ValoresReuniao; sdrs: Op[]; vendedores: Op[]; clientes: Op[] }) {
  const [estado, acao, pendente] = useActionState<EstadoReuniao, FormData>(salvarReuniao, undefined);
  const novo = !valores.id;
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {valores.id && <input type="hidden" name="id" value={valores.id} />}
      <div>
        <label htmlFor="lead_nome" className="rotulo">Nome do lead *</label>
        <input id="lead_nome" name="lead_nome" defaultValue={valores.lead_nome ?? ""} required maxLength={120} className="campo" />
      </div>
      <div>
        <label htmlFor="empresa" className="rotulo">Empresa</label>
        <input id="empresa" name="empresa" defaultValue={valores.empresa ?? ""} maxLength={120} className="campo" />
      </div>
      <div>
        <label htmlFor="lead_email" className="rotulo">E-mail do lead</label>
        <input id="lead_email" name="lead_email" type="email" defaultValue={valores.lead_email ?? ""} className="campo" />
      </div>
      <div>
        <label htmlFor="lead_telefone" className="rotulo">Telefone / WhatsApp</label>
        <input id="lead_telefone" name="lead_telefone" defaultValue={valores.lead_telefone ?? ""} maxLength={30} className="campo" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="data" className="rotulo">Data *</label>
          <input id="data" name="data" type="date" defaultValue={valores.data ?? ""} required className="campo" />
        </div>
        <div>
          <label htmlFor="hora" className="rotulo">Horário *</label>
          <input id="hora" name="hora" type="time" defaultValue={valores.hora ?? ""} required className="campo" />
        </div>
      </div>
      <div>
        <label htmlFor="cliente_id" className="rotulo">Cliente (operação)</label>
        <select id="cliente_id" name="cliente_id" defaultValue={valores.cliente_id ?? ""} className="campo">
          <option value="">—</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="sdr_id" className="rotulo">SDR responsável</label>
        <select id="sdr_id" name="sdr_id" defaultValue={valores.sdr_id ?? ""} className="campo">
          <option value="">Sem SDR (venda direta)</option>
          {sdrs.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="closer_id" className="rotulo">Vendedor / closer responsável</label>
        <select id="closer_id" name="closer_id" defaultValue={valores.closer_id ?? ""} className="campo">
          <option value="">A definir</option>
          {vendedores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="observacoes" className="rotulo">Observações</label>
        <textarea id="observacoes" name="observacoes" defaultValue={valores.observacoes ?? ""} rows={3} maxLength={1000} className="campo" placeholder="Dor do lead, contexto da qualificação, link da call…" />
      </div>
      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : novo ? "Agendar reunião" : "Salvar alterações"}</button>
      </div>
    </form>
  );
}
