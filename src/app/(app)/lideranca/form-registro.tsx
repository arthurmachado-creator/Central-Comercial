"use client";

import { useActionState, useState } from "react";
import { salvarRegistro, type EstadoLider } from "./actions";
import { Aviso } from "@/components/aviso";
import { TIPOS_REGISTRO } from "@/lib/rotulos";

export type ValoresRegistro = {
  id?: string; colaborador_id?: string; tipo?: string; titulo?: string; descricao?: string | null; prazo?: string | null; status?: string; visivel_colaborador?: boolean;
};

export function FormRegistro({ valores, pessoas }: { valores: ValoresRegistro; pessoas: { id: string; nome: string }[] }) {
  const [estado, acao, pendente] = useActionState<EstadoLider, FormData>(salvarRegistro, undefined);
  const [tipo, setTipo] = useState(valores.tipo ?? "feedback");
  const comPrazo = tipo === "plano_acao" || tipo === "pdi";
  const novo = !valores.id;
  const descricaoTipo = TIPOS_REGISTRO.find((t) => t[0] === tipo)?.[2];

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {valores.id && <input type="hidden" name="id" value={valores.id} />}
      <div>
        <label htmlFor="colaborador_id" className="rotulo">Colaborador *</label>
        <select id="colaborador_id" name="colaborador_id" defaultValue={valores.colaborador_id ?? ""} className="campo">
          <option value="">Escolha…</option>
          {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="tipo" className="rotulo">Tipo *</label>
        <select id="tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className="campo">
          {TIPOS_REGISTRO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {descricaoTipo && <p className="mt-1 text-xs text-slate-500">{descricaoTipo}</p>}
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="titulo" className="rotulo">Título *</label>
        <input id="titulo" name="titulo" defaultValue={valores.titulo ?? ""} required maxLength={160} className="campo" placeholder={comPrazo ? "Ex.: Subir para 3 reuniões agendadas por dia" : "Ex.: Ótima condução da call com o cliente X"} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="descricao" className="rotulo">{tipo === "pdi" ? "Objetivos e ações do PDI" : comPrazo ? "Ações combinadas" : "Descrição"}</label>
        <textarea
          id="descricao"
          name="descricao"
          defaultValue={valores.descricao ?? ""}
          rows={5}
          maxLength={4000}
          className="campo"
          placeholder={tipo === "pdi" ? "1. Objetivo…\n2. Como vai desenvolver (curso, mentoria, prática)…\n3. Como vamos medir…" : comPrazo ? "1. …\n2. …\n3. …" : "O que aconteceu, o impacto e o que se espera daqui pra frente."}
        />
      </div>
      <div>
        <label htmlFor="prazo" className="rotulo">Prazo de acompanhamento{comPrazo ? " *" : ""}</label>
        <input id="prazo" name="prazo" type="date" defaultValue={valores.prazo ?? ""} className="campo" />
      </div>
      {!novo && (
        <div>
          <label htmlFor="status" className="rotulo">Situação</label>
          <select id="status" name="status" defaultValue={valores.status} className="campo">
            <option value="aberto">Aberto</option>
            <option value="em_andamento">Em andamento</option>
            <option value="concluido">Concluído</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="visivel_colaborador" defaultChecked={tipo === valores.tipo && valores.visivel_colaborador !== undefined ? valores.visivel_colaborador : tipo !== "advertencia"} key={tipo} className="h-4 w-4 accent-marca-600" />
        O colaborador pode ver este registro no acesso dele
      </label>
      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
      <div className="sm:col-span-2"><button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : novo ? "Registrar" : "Salvar alterações"}</button></div>
    </form>
  );
}
