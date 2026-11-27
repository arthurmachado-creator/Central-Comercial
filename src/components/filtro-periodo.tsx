import Link from "next/link";
import { hojeISO, somarDias, type Periodo } from "@/lib/formato";

/** Filtro de período (dia/semana/mês) + equipe (+ colaborador, opcional), com navegação anterior/próximo */
export function FiltroPeriodo({
  caminho,
  periodo,
  data,
  equipe,
  equipes,
  pessoa,
  pessoas,
  operacao,
  operacoes,
}: {
  caminho: string;
  periodo: Periodo;
  data: string;
  equipe: string;
  equipes?: { id: string; nome: string }[];
  pessoa?: string;
  pessoas?: { id: string; nome: string }[];
  operacao?: string;
  operacoes?: string[];
}) {
  const passo = periodo === "dia" ? 1 : periodo === "semana" ? 7 : 31;
  const link = (d: string) =>
    `${caminho}?periodo=${periodo}&data=${d}${equipe ? `&equipe=${equipe}` : ""}${pessoa ? `&pessoa=${pessoa}` : ""}${operacao ? `&op=${encodeURIComponent(operacao)}` : ""}`;
  return (
    <form method="get" action={caminho} className="cartao mb-6 flex flex-wrap items-end gap-3 p-4">
      <div>
        <label htmlFor="periodo" className="rotulo">Período</label>
        <select id="periodo" name="periodo" defaultValue={periodo} className="campo">
          <option value="dia">Dia</option>
          <option value="semana">Semana</option>
          <option value="mes">Mês</option>
        </select>
      </div>
      <div>
        <label htmlFor="data" className="rotulo">Data de referência</label>
        <input id="data" name="data" type="date" defaultValue={data} className="campo" />
      </div>
      {equipes && (
        <div>
          <label htmlFor="equipe" className="rotulo">Equipe</label>
          <select id="equipe" name="equipe" defaultValue={equipe} className="campo">
            <option value="">Todas</option>
            {equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </div>
      )}
      {pessoas && (
        <div className="min-w-[220px]">
          <label htmlFor="pessoa" className="rotulo">Colaborador</label>
          <select id="pessoa" name="pessoa" defaultValue={pessoa ?? ""} className="campo">
            <option value="">Todos</option>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </div>
      )}
      {operacoes && operacoes.length > 0 && (
        <div className="min-w-[200px]">
          <label htmlFor="op" className="rotulo">Operação</label>
          <select id="op" name="op" defaultValue={operacao ?? ""} className="campo">
            <option value="">Todas</option>
            {operacoes.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      )}
      <button className="botao-primario">Filtrar</button>
      <div className="ml-auto flex gap-2">
        <Link href={link(somarDias(data, -passo))} className="botao-secundario">‹ Anterior</Link>
        <Link href={link(hojeISO())} className="botao-secundario">Atual</Link>
        <Link href={link(somarDias(data, passo))} className="botao-secundario">Próximo ›</Link>
      </div>
    </form>
  );
}

export const corSemaforo = (s: string) => (s === "verde" ? "selo-verde" : s === "amarelo" ? "selo-amarelo" : s === "vermelho" ? "selo-vermelho" : "selo-cinza");
