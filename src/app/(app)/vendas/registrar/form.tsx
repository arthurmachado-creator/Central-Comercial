"use client";

import { useActionState, useState } from "react";
import { registrarVenda, type EstadoVenda } from "../actions";
import { Aviso } from "@/components/aviso";

type Op = { id: string; nome: string };
type Vendedor = Op & { operacoes: string[] };

export function FormVenda({
  vendedores, sdrs, todasOperacoes, vendedorFixo, vendedorInicial, hoje,
}: { vendedores: Vendedor[]; sdrs: Op[]; todasOperacoes: string[]; vendedorFixo: boolean; vendedorInicial: string; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoVenda, FormData>(registrarVenda, undefined);
  const v = estado?.campos ?? {};
  const [vendedor, setVendedor] = useState(v.closer_id ?? vendedorInicial);
  const opsVendedor = vendedores.find((x) => x.id === vendedor)?.operacoes ?? [];
  const [outra, setOutra] = useState(false);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div>
        <label htmlFor="closer_id" className="rotulo">Vendedor *</label>
        {vendedorFixo ? (
          <>
            <input type="hidden" name="closer_id" value={vendedorInicial} />
            <p className="campo bg-slate-50">{vendedores.find((x) => x.id === vendedorInicial)?.nome ?? "Você"}</p>
          </>
        ) : (
          <select id="closer_id" name="closer_id" value={vendedor} onChange={(e) => { setVendedor(e.target.value); setOutra(false); }} className="campo">
            <option value="">Escolha…</option>
            {vendedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        )}
      </div>
      <div>
        <label htmlFor="operacao" className="rotulo">Operação (para quem vendeu) *</label>
        {opsVendedor.length > 0 && !outra ? (
          <select key={vendedor} id="operacao" name="operacao" defaultValue={opsVendedor.includes(v.operacao ?? "") ? v.operacao : opsVendedor.length === 1 ? opsVendedor[0] : ""} onChange={(e) => { if (e.target.value === "__outra") setOutra(true); }} className="campo">
            {opsVendedor.length > 1 && <option value="">Escolha…</option>}
            {opsVendedor.map((o) => <option key={o} value={o}>{o}</option>)}
            <option value="__outra">Outra operação…</option>
          </select>
        ) : (
          <>
            <input key={vendedor + "-livre"} id="operacao" name="operacao" list="ops-venda" defaultValue={v.operacao ?? ""} maxLength={120} className="campo" placeholder={vendedor ? "Digite a operação" : "Escolha o vendedor primeiro"} />
            <datalist id="ops-venda">{todasOperacoes.map((o) => <option key={o} value={o} />)}</datalist>
          </>
        )}
        {vendedor && opsVendedor.length === 0 && <p className="mt-1 text-xs text-slate-500">Este vendedor ainda não tem operações no cadastro (Admin).</p>}
      </div>
      <div>
        <label htmlFor="valor" className="rotulo">Valor da venda (R$) *</label>
        <input id="valor" name="valor" inputMode="decimal" defaultValue={v.valor ?? ""} placeholder="12.000,00" className="campo" />
      </div>
      <div>
        <label htmlFor="lead_nome" className="rotulo">Cliente *</label>
        <input id="lead_nome" name="lead_nome" defaultValue={v.lead_nome ?? ""} maxLength={120} placeholder="Nome de quem comprou" className="campo" />
      </div>
      <div>
        <label htmlFor="empresa" className="rotulo">Empresa</label>
        <input id="empresa" name="empresa" defaultValue={v.empresa ?? ""} maxLength={120} className="campo" />
      </div>
      <div>
        <label htmlFor="data" className="rotulo">Data da venda *</label>
        <input id="data" name="data" type="date" max={hoje} defaultValue={v.data ?? hoje} className="campo" />
      </div>
      <div>
        <label htmlFor="sdr_id" className="rotulo">SDR que gerou a venda</label>
        <select id="sdr_id" name="sdr_id" defaultValue={v.sdr_id ?? ""} className="campo">
          <option value="">Nenhum (venda direta)</option>
          {sdrs.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="observacoes" className="rotulo">Observação</label>
        <textarea id="observacoes" name="observacoes" defaultValue={v.observacoes ?? ""} rows={2} maxLength={1000} className="campo" placeholder="Produto, forma de pagamento, detalhes do fechamento…" />
      </div>
      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Registrando…" : "Registrar venda"}</button>
      </div>
    </form>
  );
}
