"use client";

import { useActionState, useState } from "react";
import { criarCompromisso, type EstadoCompromisso } from "../../interna-actions";
import { Aviso } from "@/components/aviso";

export function FormCompromisso({ hoje }: { hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoCompromisso, FormData>(criarCompromisso, undefined);
  const v = estado?.campos ?? {};
  const [tipo, setTipo] = useState(v.tipo || "equipe");
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      <fieldset className="sm:col-span-2">
        <legend className="rotulo">O que é</legend>
        <input type="hidden" name="tipo" value={tipo} />
        <div className="flex flex-wrap gap-2">
          {[
            ["equipe", "Reunião da equipe", "Todos os gestores e supervisores veem na agenda."],
            ["lembrete", "Lembrete para mim", "Só você vê."],
          ].map(([val, rot, desc]) => (
            <button
              key={val}
              type="button"
              aria-pressed={tipo === val}
              onClick={() => setTipo(val)}
              className={`rounded-xl border px-4 py-3 text-left ${tipo === val ? "border-marca-600 bg-marca-50" : "border-slate-300 hover:border-slate-500"}`}
            >
              <span className="block text-sm font-bold">{rot}</span>
              <span className="block text-xs text-slate-500">{desc}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <label htmlFor="titulo" className="rotulo">Título *</label>
        <input id="titulo" name="titulo" defaultValue={v.titulo ?? ""} maxLength={120} className="campo" placeholder={tipo === "equipe" ? "Ex.: Reunião de resultados do mês" : "Ex.: Ligar para o cliente Alfa"} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:col-span-2">
        <div>
          <label htmlFor="data" className="rotulo">Data *</label>
          <input id="data" name="data" type="date" defaultValue={v.data ?? hoje} className="campo" />
        </div>
        <div>
          <label htmlFor="hora" className="rotulo">Horário *</label>
          <input id="hora" name="hora" type="time" defaultValue={v.hora ?? ""} className="campo" />
        </div>
      </div>
      <div>
        <label htmlFor="local" className="rotulo">Local ou link</label>
        <input id="local" name="local" defaultValue={v.local ?? ""} maxLength={200} className="campo" placeholder="Sala Dubai, link do Meet…" />
      </div>
      {tipo === "equipe" && (
        <div>
          <label htmlFor="participantes" className="rotulo">Participantes</label>
          <input id="participantes" name="participantes" defaultValue={v.participantes ?? ""} maxLength={500} className="campo" placeholder="Ex.: supervisores e closers" />
        </div>
      )}
      <div className="sm:col-span-2">
        <label htmlFor="observacoes" className="rotulo">Pauta / observações</label>
        <textarea id="observacoes" name="observacoes" defaultValue={v.observacoes ?? ""} rows={3} maxLength={1000} className="campo" />
      </div>
      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className="botao-primario" disabled={pendente}>{pendente ? "Salvando…" : tipo === "equipe" ? "Agendar reunião da equipe" : "Salvar lembrete"}</button>
      </div>
    </form>
  );
}
