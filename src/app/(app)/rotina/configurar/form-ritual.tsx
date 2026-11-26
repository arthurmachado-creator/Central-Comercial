"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarRitual, excluirRitual, type EstadoRotina } from "../actions";
import { DIAS, type Ritual } from "@/lib/rotina";

export function FormRitual({ ritual }: { ritual?: Ritual }) {
  const [estado, acao, pendente] = useActionState<EstadoRotina, FormData>(salvarRitual, undefined);
  const [confirmar, setConfirmar] = useState(false);
  const [estadoEx, setEstadoEx] = useState<EstadoRotina>();
  const [excluindo, iniciar] = useTransition();
  const p = ritual?.id ?? "novo";
  const msg = estadoEx ?? estado;

  return (
    <form action={acao} key={ritual ? ritual.id : estado?.salvoEm ?? "novo"} className="cartao grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[130px_110px_1fr_1fr_1fr]">
      {ritual && <input type="hidden" name="id" value={ritual.id} />}
      <div>
        <label htmlFor={`dia-${p}`} className="rotulo">Dia</label>
        <select id={`dia-${p}`} name="dia_semana" defaultValue={ritual?.dia_semana ?? 1} className="campo">
          {DIAS.slice(1).map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`hora-${p}`} className="rotulo">Horário</label>
        <input id={`hora-${p}`} name="hora" type="time" defaultValue={ritual?.hora.slice(0, 5) ?? "09:30"} required className="campo" />
      </div>
      <div>
        <label htmlFor={`tit-${p}`} className="rotulo">Encontro *</label>
        <input id={`tit-${p}`} name="titulo" defaultValue={ritual?.titulo ?? ""} required maxLength={40} className="campo" placeholder="Daily, Treinamento…" />
      </div>
      <div>
        <label htmlFor={`loc-${p}`} className="rotulo">Local</label>
        <input id={`loc-${p}`} name="local" defaultValue={ritual?.local ?? ""} maxLength={60} className="campo" placeholder="Sala New York" />
      </div>
      <div>
        <label htmlFor={`det-${p}`} className="rotulo">Detalhe do local</label>
        <input id={`det-${p}`} name="local_detalhe" defaultValue={ritual?.local_detalhe ?? ""} maxLength={60} className="campo" placeholder="Sala do café" />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-5">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="destaque" defaultChecked={ritual?.destaque ?? false} className="h-4 w-4 accent-marca-600" /> Card em verde-limão
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={ritual?.ativo ?? true} className="h-4 w-4 accent-marca-600" /> Ativo
        </label>
        <span className="flex-1" />
        {msg?.erro && <span role="alert" className="text-sm font-medium text-red-700">{msg.erro}</span>}
        {msg?.ok && <span role="status" className="text-sm font-medium text-emerald-700">{msg.ok}</span>}
        {ritual && (!confirmar ? (
          <button type="button" className="botao-secundario" onClick={() => setConfirmar(true)}>Excluir</button>
        ) : (
          <>
            <button type="button" className="botao-perigo" disabled={excluindo} onClick={() => iniciar(async () => { setEstadoEx(await excluirRitual(ritual.id)); setConfirmar(false); })}>Confirmar exclusão</button>
            <button type="button" className="botao-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
          </>
        ))}
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : ritual ? "Salvar" : "Adicionar encontro"}</button>
      </div>
    </form>
  );
}
