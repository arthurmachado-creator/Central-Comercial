import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { ehDataISO, ehUUID, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_METRICA, type Funcao, FUNCOES_COMERCIAIS } from "@/lib/rotulos";
import { Individual } from "./individual";

export const metadata = { title: "Performance" };

type Linha = { colaborador_id: string; nome: string; funcao: Funcao; metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string };

const barra = (s: string) => (s === "verde" ? "bg-emerald-500" : s === "amarelo" ? "bg-amber-400" : "bg-red-500");
const semaforoDe = (p: number) => (p >= 100 ? "verde" : p >= 70 ? "amarelo" : "vermelho");

export default async function PerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "semana" ? sp.periodo : "mes";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);
  const lider = ehLider(perfil);
  // Colaborador vê sempre o próprio desempenho; líder escolhe a pessoa no filtro
  const pessoa = lider ? (ehUUID(sp.pessoa) ? sp.pessoa : "") : perfil.id;
  // Num período em andamento, a meta é comparada só até hoje (dias úteis já passados)
  const hoje = hojeISO();
  const fimCalculo = fim > hoje && inicio <= hoje ? hoje : fim;

  const [{ data: raw, error }, { data: equipes }, { data: semMetaRaw }] = await Promise.all([
    supabase.rpc("atingimento_metas", { p_inicio: inicio, p_fim: fimCalculo, p_equipe: equipe || null }),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
    (() => {
      let q = supabase.from("colaboradores").select("id, nome_completo, funcao").eq("ativo", true).in("funcao", FUNCOES_COMERCIAIS);
      if (equipe) q = q.eq("equipe_id", equipe);
      return q;
    })(),
  ]);
  const linhas = ((raw ?? []) as Linha[]).map((l) => ({ ...l, realizado: Number(l.realizado), meta: Number(l.meta), atingimento: Number(l.atingimento) }));

  const porPessoa = new Map<string, { id: string; nome: string; funcao: Funcao; metas: Linha[] }>();
  linhas.forEach((l) => {
    const p = porPessoa.get(l.colaborador_id) ?? { id: l.colaborador_id, nome: l.nome, funcao: l.funcao, metas: [] };
    p.metas.push(l);
    porPessoa.set(l.colaborador_id, p);
  });
  const ranking = [...porPessoa.values()]
    .map((p) => {
      const media = Math.round((p.metas.reduce((a, m) => a + Math.min(m.atingimento, 200), 0) / p.metas.length) * 10) / 10;
      return { ...p, media, batidas: p.metas.filter((m) => m.semaforo === "verde").length };
    })
    .sort((a, b) => b.media - a.media);
  const semMeta = (semMetaRaw ?? []).filter((c) => !porPessoa.has(c.id));
  const cont = { verde: 0, amarelo: 0, vermelho: 0 };
  ranking.forEach((r) => cont[semaforoDe(r.media) as keyof typeof cont]++);
  const mediaTime = ranking.length ? Math.round((ranking.reduce((a, r) => a + r.media, 0) / ranking.length) * 10) / 10 : null;
  const fmtValor = (m: string, v: number) => (m === "faturamento" ? moeda(v) : num(Math.round(v * 10) / 10));

  return (
    <>
      <Cabecalho
        titulo={lider ? "Metas e performance" : "Minha performance"}
        descricao={`${rotulo.charAt(0).toUpperCase() + rotulo.slice(1)}${fimCalculo !== fim ? " · comparado até hoje" : ""}`}
        acoes={<Link href="/metas" className="botao-secundario">{perfil.nivel_acesso === "gestor" ? "Configurar metas" : "Ver metas"}</Link>}
      />
      <FiltroPeriodo caminho="/performance" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} pessoa={lider ? pessoa : undefined} pessoas={lider ? (semMetaRaw ?? []).map((c) => ({ id: c.id, nome: c.nome_completo })).sort((a, b) => a.nome.localeCompare(b.nome)) : undefined} />
      {pessoa && <Individual supabase={supabase} pessoa={pessoa} inicio={inicio} fim={fimCalculo} metas={linhas.filter((l) => l.colaborador_id === pessoa)} lider={lider} />}
      {error && <div className="mb-4"><Aviso tipo="erro">Não foi possível calcular. Confira se o arquivo 0006 do banco foi rodado no Supabase.</Aviso></div>}

      {!pessoa && (
      <>
      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="cartao p-4"><p className="rotulo">Atingimento médio</p><p className="font-display text-4xl text-slate-900">{pct(mediaTime)}</p></div>
        <div className="cartao p-4"><p className="rotulo">Na meta</p><p className="font-display text-4xl text-emerald-700">{cont.verde}</p><p className="text-xs text-slate-500">100% ou mais</p></div>
        <div className="cartao p-4"><p className="rotulo">Atenção</p><p className="font-display text-4xl text-amber-700">{cont.amarelo}</p><p className="text-xs text-slate-500">70% a 99%</p></div>
        <div className="cartao p-4"><p className="rotulo">Abaixo</p><p className="font-display text-4xl text-red-700">{cont.vermelho}</p><p className="text-xs text-slate-500">menos de 70%</p></div>
        <div className="cartao p-4"><p className="rotulo">Sem meta</p><p className="font-display text-4xl text-slate-500">{semMeta.length}</p><p className="text-xs text-slate-500">ninguém mede sem meta</p></div>
      </section>

      {ranking.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhuma meta vale para este período.{" "}
          {perfil.nivel_acesso === "gestor" && <Link href="/metas" className="font-semibold text-marca-700 hover:underline">Cadastrar metas</Link>}
        </div>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl uppercase tracking-wide">Ranking geral</h2>
          {ranking.map((r, i) => {
            const s = semaforoDe(r.media);
            return (
              <article key={r.id} className="cartao grid gap-4 p-4 lg:grid-cols-[260px_1fr]">
                <div className="flex items-start gap-3">
                  <span className={`font-display text-3xl ${i === 0 ? "text-marca-600" : "text-slate-500"}`}>{i + 1}º</span>
                  <div className="min-w-0">
                    <Link href={`/equipe/${r.id}`} className="block truncate font-semibold text-slate-900 hover:text-marca-600">{r.nome}</Link>
                    <p className="text-xs text-slate-500">{ROTULO_FUNCAO[r.funcao]} · {r.batidas} de {r.metas.length} metas batidas</p>
                    <span className={`${corSemaforo(s)} mt-2`}>{pct(r.media)} na média</span>
                  </div>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {r.metas.map((m) => (
                    <li key={m.metrica}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <span className="text-slate-600">{ROTULO_METRICA[m.metrica]}</span>
                        <span className="text-xs text-slate-500"><strong className="text-slate-900">{fmtValor(m.metrica, m.realizado)}</strong> de {fmtValor(m.metrica, m.meta)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded bg-slate-100"><div className={`h-full rounded ${barra(m.semaforo)}`} style={{ width: `${Math.min(100, m.atingimento)}%` }} /></div>
                        <span className={`w-12 text-right text-xs font-bold ${m.semaforo === "verde" ? "text-emerald-700" : m.semaforo === "amarelo" ? "text-amber-700" : "text-red-700"}`}>{pct(m.atingimento)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>
      )}

      </>
      )}

      {lider && !pessoa && semMeta.length > 0 && (
        <p className="mt-6 text-sm text-slate-500">
          Sem nenhuma meta no período: {semMeta.map((s) => `${s.nome_completo} (${ROTULO_FUNCAO[s.funcao as Funcao]})`).join(", ")}.
        </p>
      )}
    </>
  );
}
