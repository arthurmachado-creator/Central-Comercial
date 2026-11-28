import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { ehDataISO, ehUUID, hojeISO, num, parseISO, somarDias } from "@/lib/formato";
import { ROTULO_FUNCAO, ehSdr } from "@/lib/rotulos";
import { pessoasGerenciaveis, type Pessoa } from "@/lib/pessoas";
import { LinhaAtividade, type Atividade } from "./linha-atividade";

export const metadata = { title: "Prospecção" };

export default async function ProspeccaoPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const data = ehDataISO(sp.data) ? sp.data : hoje;
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const lider = ehLider(perfil);

  let pessoas: Pessoa[];
  if (lider) {
    pessoas = (await pessoasGerenciaveis(supabase, perfil)).filter((p) => ehSdr(p.funcao) || p.funcao === "vendedor");
    if (equipe) pessoas = pessoas.filter((p) => p.equipe_id === equipe);
  } else {
    pessoas = [{ id: perfil.id, nome: perfil.nome_completo, funcao: perfil.funcao, equipe_id: perfil.equipe_id, equipe: null }];
  }

  const ids = pessoas.map((p) => p.id);
  const [{ data: ativRaw }, { data: clientes }, { data: reun }, { data: equipes }, metas] = await Promise.all([
    ids.length
      ? supabase.from("atividades_diarias").select("id, colaborador_id, cliente_id, observacoes, prospeccoes, ligacoes, ligacoes_atendidas, mensagens, whatsapp, email, linkedin, contatos_efetivos, leads_trabalhados, leads_qualificados").eq("data", data).in("colaborador_id", ids).order("criado_em")
      : Promise.resolve({ data: [] }),
    supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
    ids.length ? supabase.from("reunioes").select("sdr_id").eq("agendada_em", data).is("reuniao_origem_id", null).in("sdr_id", ids) : Promise.resolve({ data: [] }),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
    Promise.all(pessoas.map((p) => supabase.rpc("meta_para", { p_colaborador: p.id, p_metrica: "prospeccoes", p_inicio: data, p_fim: data }).then((r) => [p.id, r.data as number | null] as const))),
  ]);
  const ativ = (ativRaw ?? []) as (Atividade & { colaborador_id: string })[];
  const metaDe = new Map(metas);
  const agendadasDe = new Map<string, number>();
  (reun ?? []).forEach((r) => r.sdr_id && agendadasDe.set(r.sdr_id, (agendadasDe.get(r.sdr_id) ?? 0) + 1));
  const totalTime = ativ.reduce((a, x) => a + x.prospeccoes, 0);
  const semLancamento = pessoas.filter((p) => !ativ.some((a) => a.colaborador_id === p.id));
  const dataLonga = parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  const link = (d: string) => `/prospeccao?data=${d}${equipe ? `&equipe=${equipe}` : ""}`;

  return (
    <>
      <Cabecalho
        titulo="Prospecção do dia"
        descricao={dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1)}
        acoes={
          <>
            <Link href="/reunioes/nova" className="botao-secundario">Agendar reunião</Link>
            <Link href="/sdr" className="botao-secundario">Painel dos SDRs</Link>
          </>
        }
      />

      <form method="get" className="cartao mb-4 flex flex-wrap items-end gap-3 p-4">
        <Link href={link(somarDias(data, -1))} className="botao-secundario" aria-label="Dia anterior">‹</Link>
        <div>
          <label htmlFor="data" className="rotulo">Data</label>
          <input id="data" name="data" type="date" defaultValue={data} max={somarDias(hoje, 1)} className="campo" />
        </div>
        <Link href={link(somarDias(data, 1))} className="botao-secundario" aria-label="Próximo dia">›</Link>
        {lider && (
          <div>
            <label htmlFor="equipe" className="rotulo">Equipe</label>
            <select id="equipe" name="equipe" defaultValue={equipe} className="campo">
              <option value="">Todas</option>
              {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          </div>
        )}
        <button className="botao-secundario">Ver</button>
        {lider && (
          <p className="ml-auto text-sm text-slate-500">
            Time: <strong className="text-slate-900">{num(totalTime)}</strong> prospecções
            {semLancamento.length > 0 && <> · <span className="text-amber-700">{semLancamento.length} sem lançamento</span></>}
          </p>
        )}
      </form>

      {(clientes ?? []).length === 0 && perfil.nivel_acesso === "gestor" && (
        <p className="mb-4 rounded-lg border border-marca-600/40 bg-marca-50 px-3 py-2 text-sm text-slate-900">
          Dica: cadastre os clientes em <Link href="/cadastros" className="font-semibold text-marca-700 underline">Cadastros</Link> para lançar a prospecção separada por cliente.
        </p>
      )}

      {pessoas.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">Nenhum SDR ou vendedor ativo {equipe ? "nesta equipe" : "para lançar"}.</div>
      ) : (
        <div className="flex flex-col gap-4">
          {pessoas.map((p) => {
            const linhas = ativ.filter((a) => a.colaborador_id === p.id);
            const total = linhas.reduce((a, x) => a + x.prospeccoes, 0);
            const meta = metaDe.get(p.id) ?? null;
            const pc = meta ? Math.round((total / meta) * 100) : null;
            return (
              <section key={p.id} className="cartao overflow-hidden">
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                  <div>
                    <p className="font-semibold text-slate-900">{p.nome}</p>
                    <p className="text-xs text-slate-500">{ROTULO_FUNCAO[p.funcao]}{p.equipe ? ` · ${p.equipe}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <span>
                      <strong className="font-display text-2xl text-slate-900">{num(total)}</strong> prospecções
                      {meta ? <span className="text-slate-500"> de {num(meta)}</span> : <span className="text-slate-500"> · sem meta</span>}
                    </span>
                    {pc !== null && <span className={pc >= 100 ? "selo-verde" : pc >= 70 ? "selo-amarelo" : "selo-vermelho"}>{pc}%</span>}
                    <span className="selo-azul">{agendadasDe.get(p.id) ?? 0} reuniões agendadas</span>
                  </div>
                </header>
                {meta ? (
                  <div className="h-1 bg-slate-100"><div className={`h-full ${pc! >= 100 ? "bg-emerald-500" : pc! >= 70 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${Math.min(100, pc!)}%` }} /></div>
                ) : null}
                <div className="divide-y divide-slate-200">
                  {linhas.map((a) => (
                    <LinhaAtividade key={a.id} colaboradorId={p.id} data={data} clientes={clientes ?? []} atividade={a} podeExcluir={lider} />
                  ))}
                </div>
                <div className="p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{linhas.length ? "Lançar outro cliente" : "Lançar o dia"}</p>
                  <LinhaAtividade colaboradorId={p.id} data={data} clientes={clientes ?? []} podeExcluir={false} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
