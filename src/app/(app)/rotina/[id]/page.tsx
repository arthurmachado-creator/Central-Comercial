import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehDataISO, ehUUID, hojeISO, parseISO, somarDias } from "@/lib/formato";
import { ROTULO_FUNCAO } from "@/lib/rotulos";
import { pessoasGerenciaveis } from "@/lib/pessoas";
import { DIAS, dataNaSemana, diaIso, horaQuadro, segundaDaSemana, type Ritual } from "@/lib/rotina";
import { LinhaChamada } from "./linha-chamada";
import { marcarTodosPresentes, type StatusChamada } from "../actions";

export const metadata = { title: "Chamada do encontro" };

const ROTULO: Record<string, string> = { presente: "Presente", atrasado: "Atrasado", ausente: "Faltou", justificado: "Justificou" };

export default async function ChamadaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  if (!ehUUID(id)) notFound();
  const sp = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const { data: rRaw } = await supabase.from("rituais").select("*").eq("id", id).maybeSingle();
  if (!rRaw) notFound();
  const r = rRaw as Ritual;
  const hoje = hojeISO();

  // A data precisa cair no dia do encontro; se não, vai para o encontro da semana escolhida
  const base = ehDataISO(sp.data) ? sp.data : hoje;
  if (diaIso(base) !== r.dia_semana) redirect(`/rotina/${id}?data=${dataNaSemana(segundaDaSemana(base), r.dia_semana)}`);
  const data = base;
  const lider = ehLider(perfil);

  const [{ data: chamada }, pessoasTodas] = await Promise.all([
    supabase.from("ritual_presencas").select("colaborador_id, status, observacao").eq("ritual_id", id).eq("data", data),
    lider ? pessoasGerenciaveis(supabase, perfil) : Promise.resolve([]),
  ]);
  const pessoas = pessoasTodas.filter((p) => p.funcao !== "gestor");
  const porPessoa = new Map((chamada ?? []).map((c) => [c.colaborador_id, c]));
  const conta = (s: string) => (chamada ?? []).filter((c) => c.status === s).length;
  const pendentes = pessoas.filter((p) => !porPessoa.has(p.id));
  const futuro = data > hoje;
  const dataLonga = parseISO(data).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href={`/rotina?semana=${segundaDaSemana(data)}`} className="text-sm font-semibold text-slate-500 hover:text-slate-900">‹ Rotina do time</Link>
          <p className="mt-3 font-display text-2xl uppercase tracking-wide text-marca-600">{DIAS[r.dia_semana]} · {horaQuadro(r.hora)}</p>
          <h1 className="font-display text-4xl uppercase leading-none text-slate-900 sm:text-5xl">{r.titulo}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {dataLonga}{r.local ? ` · ${r.local}` : ""}{r.local_detalhe ? ` (${r.local_detalhe})` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/rotina/${id}?data=${somarDias(data, -7)}`} className="botao-secundario">‹ {DIAS[r.dia_semana]} anterior</Link>
          <Link href={`/rotina/${id}?data=${somarDias(data, 7)}`} className="botao-secundario">Próxima ›</Link>
        </div>
      </div>

      {!lider ? (
        <div className="cartao p-6">
          <p className="text-sm text-slate-500">Sua presença neste encontro</p>
          <p className="mt-1 font-display text-3xl uppercase text-slate-900">
            {porPessoa.get(perfil.id) ? ROTULO[porPessoa.get(perfil.id)!.status] : futuro ? "Ainda não aconteceu" : "Sem registro"}
          </p>
          {porPessoa.get(perfil.id)?.observacao && <p className="mt-2 text-sm text-slate-600">{porPessoa.get(perfil.id)!.observacao}</p>}
        </div>
      ) : (
        <>
          <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Convocados", pessoas.length, "text-slate-900"],
              ["Presentes", conta("presente"), "text-emerald-700"],
              ["Atrasados", conta("atrasado"), "text-amber-700"],
              ["Faltaram", conta("ausente"), "text-red-700"],
              ["Pendentes", pendentes.length, pendentes.length ? "text-amber-700" : "text-slate-900"],
            ].map(([t, v, cor]) => (
              <div key={t as string} className="cartao p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
                <p className={`font-display text-3xl ${cor}`}>{v}</p>
              </div>
            ))}
          </section>

          {futuro && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Este encontro ainda não aconteceu. Você já pode deixar justificativas registradas.</p>}

          <section className="cartao overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h2 className="font-display text-xl uppercase tracking-wide">Lista de presença</h2>
              {pendentes.length > 0 && !futuro && (
                <form action={marcarTodosPresentes}>
                  <input type="hidden" name="ritual_id" value={id} />
                  <input type="hidden" name="data" value={data} />
                  {pendentes.map((p) => <input key={p.id} type="hidden" name="ids" value={p.id} />)}
                  <button className="botao-primario">Marcar os {pendentes.length} pendentes como presentes</button>
                </form>
              )}
            </div>
            {pessoas.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">Nenhum colaborador ativo para a chamada. Cadastre o time em Colaboradores.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {pessoas.map((p) => {
                  const c = porPessoa.get(p.id);
                  return (
                    <LinhaChamada
                      key={`${p.id}-${data}`}
                      ritualId={id}
                      data={data}
                      pessoa={{ id: p.id, nome: p.nome, detalhe: `${ROTULO_FUNCAO[p.funcao]}${p.equipe ? " · " + p.equipe : ""}` }}
                      inicial={{ status: (c?.status as StatusChamada) ?? null, observacao: c?.observacao ?? null }}
                    />
                  );
                })}
              </ul>
            )}
          </section>
          <p className="mt-3 text-xs text-slate-500">Clique no status para salvar na hora. Clicar de novo no mesmo status apaga a marcação.</p>
        </>
      )}
    </>
  );
}
