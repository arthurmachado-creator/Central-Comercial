import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { diretorio, pessoasGerenciaveis } from "@/lib/pessoas";
import { ehDataISO, ehUUID, hojeISO, parseISO, somarDias } from "@/lib/formato";
import { NovaMeta, Quadro, TrazerPendentes, type Cartao } from "./quadro";
import type { StatusKanban } from "./actions";

export const metadata = { title: "Kanban" };

export default async function KanbanPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const lider = ehLider(perfil);
  const hoje = hojeISO();
  const data = ehDataISO(sp.data) ? sp.data : hoje;
  const pessoa = lider && ehUUID(sp.pessoa) ? sp.pessoa : "";

  const [time, gerenciaveis] = await Promise.all([diretorio(supabase), lider ? pessoasGerenciaveis(supabase, perfil) : Promise.resolve([])]);
  let q = supabase.from("kanban_cartoes").select("id, titulo, descricao, responsavel_id, status, ordem").eq("data", data).order("ordem");
  if (pessoa) q = q.or(`responsavel_id.eq.${pessoa},responsavel_id.is.null`);
  const { data: raw, error } = await q;
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const cartoes: Cartao[] = ((raw ?? []) as { id: string; titulo: string; descricao: string | null; responsavel_id: string | null; status: StatusKanban }[]).map((c) => ({
    id: c.id,
    titulo: c.titulo,
    descricao: c.descricao,
    responsavelId: c.responsavel_id,
    responsavel: c.responsavel_id ? nome.get(c.responsavel_id)?.split(" ")[0] ?? "—" : "Time todo",
    status: c.status,
    meu: c.responsavel_id === perfil.id,
  }));

  const total = cartoes.length;
  const cumpridas = cartoes.filter((c) => c.status === "cumprido").length;
  const naoCumpridas = cartoes.filter((c) => c.status === "nao_cumprido").length;
  const abertas = total - cumpridas - naoCumpridas;
  const pct = total ? Math.round((cumpridas / total) * 100) : 0;

  const rotuloDia = parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  const link = (d: string) => `/kanban?data=${d}${pessoa ? `&pessoa=${pessoa}` : ""}`;
  const pular = (d: string, passo: number) => {
    let x = somarDias(d, passo);
    for (let i = 0; i < 3; i++) { const g = parseISO(x).getDay(); if (g !== 0 && g !== 6) break; x = somarDias(x, passo); }
    return x;
  };

  return (
    <>
      <Cabecalho
        titulo="Kanban"
        descricao={`Metas do dia · ${rotuloDia.charAt(0).toUpperCase()}${rotuloDia.slice(1)}${data === hoje ? " (hoje)" : ""}`}
        acoes={lider && <TrazerPendentes data={data} />}
      />

      <form method="get" className="cartao mb-4 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor="data" className="rotulo">Dia</label>
          <input id="data" name="data" type="date" defaultValue={data} className="campo" />
        </div>
        {lider && (
          <div className="min-w-[220px]">
            <label htmlFor="pessoa" className="rotulo">Colaborador</label>
            <select id="pessoa" name="pessoa" defaultValue={pessoa} className="campo">
              <option value="">Todos</option>
              {time.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>
        )}
        <button className="botao-primario">Filtrar</button>
        <div className="ml-auto flex gap-2">
          <Link href={link(pular(data, -1))} className="botao-secundario">‹ Anterior</Link>
          <Link href={link(hoje)} className="botao-secundario">Hoje</Link>
          <Link href={link(pular(data, 1))} className="botao-secundario">Próximo ›</Link>
        </div>
      </form>

      {error && (
        <div className="mb-4">
          <Aviso tipo="erro">O Kanban ainda não está instalado no banco. Rode o arquivo supabase/migrations/0016_kanban.sql no SQL Editor do Supabase.</Aviso>
        </div>
      )}

      <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2 rounded-xl bg-marca-600 p-4 text-tinta sm:col-span-1">
          <p className="text-xs font-bold uppercase tracking-wide">Cumprimos</p>
          <p className="font-display text-4xl leading-none">{pct}%</p>
          <p className="text-xs font-semibold opacity-80">{cumpridas} de {total} metas</p>
        </div>
        {[
          ["Precisam ser cumpridas", abertas, "A cumprir + em andamento"],
          ["Cumpridas", cumpridas, ""],
          ["Não cumpridas", naoCumpridas, ""],
        ].map(([t, v, s]) => (
          <div key={t as string} className="cartao p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
            <p className="font-display text-3xl text-slate-900">{v}</p>
            {s && <p className="text-[11px] text-slate-500">{s}</p>}
          </div>
        ))}
      </section>

      {lider && <NovaMeta data={data} pessoas={gerenciaveis.map((p) => ({ id: p.id, nome: p.nome })).filter((p) => p.id !== perfil.id)} />}

      <Quadro key={data + pessoa} cartoes={cartoes} lider={lider} />
      <p className="mt-3 text-xs text-slate-500">
        Arraste o cartão para outra coluna ou use o seletor dele. {lider ? "No dia seguinte, “Trazer pendentes do dia anterior” copia o que ficou em aberto para o novo dia e marca como “Não cumprido” no dia em que ficou para trás." : "Você move os seus cartões; os do time todo, o líder move."}
      </p>
    </>
  );
}
