"use client";

import { useActionState, useState, useTransition } from "react";
import { salvarParticipante, removerParticipante, type EstadoTreino } from "../actions";

export type LinhaPart = {
  colaborador_id: string; nome: string; detalhe: string; presenca: string; nota: number | null;
  aproveitamento: string | null; observacoes: string | null; obrigatorio: boolean; podeEditar: boolean;
};

const PRES: Record<string, string> = { pendente: "Pendente", presente: "Presente", ausente: "Faltou", justificado: "Justificou" };

export function LinhaParticipante({ treinamentoId, p }: { treinamentoId: string; p: LinhaPart }) {
  const [estado, acao, pendente] = useActionState<EstadoTreino, FormData>(salvarParticipante, undefined);
  const [presenca, setPresenca] = useState(p.presenca);
  const [removendo, iniciar] = useTransition();
  const [rem, setRem] = useState<EstadoTreino>();
  const avalia = presenca === "presente";
  const id = p.colaborador_id;

  if (!p.podeEditar) {
    return (
      <tr>
        <td><span className="font-semibold">{p.nome}</span><span className="block text-xs text-slate-500">{p.detalhe}</span></td>
        <td>{PRES[p.presenca]}</td><td>{p.nota ?? "—"}</td><td className="capitalize">{p.aproveitamento ?? "—"}</td><td>{p.observacoes ?? "—"}</td><td>{p.obrigatorio ? "Sim" : "Não"}</td><td />
      </tr>
    );
  }

  return (
    <tr className="align-top">
      <td>
        <span className="font-semibold">{p.nome}</span>
        <span className="block text-xs text-slate-500">{p.detalhe}</span>
        {(estado?.erro || rem?.erro) && <span role="alert" className="mt-1 block max-w-[220px] whitespace-normal text-xs font-medium text-red-700">{estado?.erro ?? rem?.erro}</span>}
        {estado?.ok && !estado.erro && <span role="status" className="mt-1 block text-xs font-medium text-emerald-700">{estado.ok}</span>}
      </td>
      <td>
        <form id={`f-${id}`} action={acao}>
          <input type="hidden" name="treinamento_id" value={treinamentoId} />
          <input type="hidden" name="colaborador_id" value={id} />
        </form>
        <select form={`f-${id}`} name="presenca" value={presenca} onChange={(e) => setPresenca(e.target.value)} aria-label={`Presença de ${p.nome}`} className="campo w-36">
          {Object.entries(PRES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </td>
      <td>
        <input form={`f-${id}`} name="nota" type="number" min={0} max={10} step={0.5} defaultValue={p.nota ?? ""} disabled={!avalia} aria-label={`Nota de ${p.nome}`} className="campo w-20 disabled:bg-slate-50" />
      </td>
      <td>
        <select form={`f-${id}`} name="aproveitamento" defaultValue={p.aproveitamento ?? ""} disabled={!avalia} aria-label={`Aproveitamento de ${p.nome}`} className="campo w-36 disabled:bg-slate-50">
          <option value="">—</option>
          <option value="insuficiente">Insuficiente</option>
          <option value="regular">Regular</option>
          <option value="bom">Bom</option>
          <option value="excelente">Excelente</option>
        </select>
      </td>
      <td>
        <input form={`f-${id}`} name="observacoes" defaultValue={p.observacoes ?? ""} maxLength={500} aria-label={`Observações sobre ${p.nome}`} className="campo min-w-[180px]" />
      </td>
      <td className="text-center">
        <input form={`f-${id}`} name="obrigatorio" type="checkbox" defaultChecked={p.obrigatorio} aria-label="Participação obrigatória" className="h-4 w-4 accent-marca-600" />
      </td>
      <td>
        <div className="flex gap-2">
          <button form={`f-${id}`} type="submit" className="botao-primario px-3 py-1.5" disabled={pendente}>{pendente ? "…" : "Salvar"}</button>
          <button type="button" className="botao-secundario px-3 py-1.5" disabled={removendo} onClick={() => iniciar(async () => setRem(await removerParticipante(treinamentoId, id)))} title="Tirar da lista">
            Remover
          </button>
        </div>
      </td>
    </tr>
  );
}
