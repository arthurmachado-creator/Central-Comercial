import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataBR, ehUUID, hojeISO, FUSO } from "@/lib/formato";
import { ROTULO_REGISTRO, ROTULO_STATUS_REGISTRO } from "@/lib/rotulos";
import { diretorio, pessoasGerenciaveis } from "@/lib/pessoas";
import { FormRegistro } from "../form-registro";
import { FormAcompanhamento, ExcluirRegistro } from "./acompanhamento";

export const metadata = { title: "Acompanhamento" };

const quando = (ts: string) => new Date(ts).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function RegistroPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  if (!ehUUID(id)) notFound();
  const sp = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const { data: r } = await supabase.from("registros_lider").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const lider = ehLider(perfil);
  const [{ data: hist }, time, gerenciaveis] = await Promise.all([
    supabase.from("registros_lider_historico").select("id, nota, status_novo, criado_por, criado_em").eq("registro_id", id).order("criado_em", { ascending: false }),
    diretorio(supabase),
    lider ? pessoasGerenciaveis(supabase, perfil) : Promise.resolve([]),
  ]);
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const vencido = r.prazo && r.prazo < hojeISO() && (r.status === "aberto" || r.status === "em_andamento");
  const podeEditar = lider && gerenciaveis.some((g) => g.id === r.colaborador_id && g.id !== perfil.id);

  return (
    <>
      <Cabecalho
        titulo={r.titulo}
        descricao={`${ROTULO_REGISTRO[r.tipo]} · ${nome.get(r.colaborador_id) ?? "—"}`}
        acoes={
          <>
            {lider && <Link href={`/equipe/${r.colaborador_id}`} className="botao-secundario">Ver colaborador</Link>}
            <Link href="/lideranca" className="botao-secundario">Voltar</Link>
          </>
        }
      />
      {sp.criado && <div className="mb-4"><Aviso tipo="sucesso">Registro criado. Use “Novo acompanhamento” para anotar a evolução até o prazo.</Aviso></div>}
      {vencido && <div className="mb-4"><Aviso tipo="erro">O prazo venceu em {dataBR(r.prazo)}. Registre o acompanhamento e conclua ou defina um novo prazo.</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="cartao p-3"><p className="rotulo">Situação</p><span className={r.status === "concluido" ? "selo-verde" : r.status === "cancelado" ? "selo-cinza" : "selo-azul"}>{ROTULO_STATUS_REGISTRO[r.status]}</span></div>
        <div className="cartao p-3"><p className="rotulo">Prazo</p><p className={`font-semibold ${vencido ? "text-red-700" : ""}`}>{r.prazo ? dataBR(r.prazo) : "Sem prazo"}</p></div>
        <div className="cartao p-3"><p className="rotulo">Registrado por</p><p className="font-semibold">{r.criado_por ? nome.get(r.criado_por) ?? "—" : "—"}</p><p className="text-xs text-slate-500">{quando(r.criado_em)}</p></div>
        <div className="cartao p-3"><p className="rotulo">Visibilidade</p><p className="font-semibold">{r.visivel_colaborador ? "Colaborador vê" : "Só líderes"}</p>{r.concluido_em && <p className="text-xs text-slate-500">Concluído em {dataBR(r.concluido_em)}</p>}</div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {r.descricao && (
            <section className="cartao p-5">
              <h2 className="mb-2 font-display text-xl uppercase tracking-wide">{r.tipo === "pdi" ? "Objetivos e ações" : r.tipo === "plano_acao" ? "Ações combinadas" : "Descrição"}</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{r.descricao}</p>
            </section>
          )}
          <section className="cartao p-5">
            <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Histórico de evolução</h2>
            {podeEditar && <div className="mb-6"><FormAcompanhamento registroId={r.id} statusAtual={r.status} /></div>}
            <ol className="relative border-l-2 border-slate-200 pl-5">
              {(hist ?? []).map((h) => (
                <li key={h.id} className="mb-5">
                  <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-marca-600" aria-hidden="true" />
                  <p className="text-xs text-slate-500">{quando(h.criado_em)} · {h.criado_por ? nome.get(h.criado_por) ?? "—" : "—"}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-900">{h.nota}</p>
                  {h.status_novo && <span className="selo-azul mt-1">Situação: {ROTULO_STATUS_REGISTRO[h.status_novo]}</span>}
                </li>
              ))}
              <li>
                <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-slate-400" aria-hidden="true" />
                <p className="text-xs text-slate-500">{quando(r.criado_em)} · {r.criado_por ? nome.get(r.criado_por) ?? "—" : "—"}</p>
                <p className="mt-1 text-sm text-slate-900">Registro criado</p>
              </li>
            </ol>
          </section>
        </div>
        {podeEditar && (
          <section className="cartao h-fit p-5">
            <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Editar registro</h2>
            <FormRegistro
              valores={{ id: r.id, colaborador_id: r.colaborador_id, tipo: r.tipo, titulo: r.titulo, descricao: r.descricao, prazo: r.prazo, status: r.status, visivel_colaborador: r.visivel_colaborador }}
              pessoas={gerenciaveis.filter((g) => g.id !== perfil.id).map((g) => ({ id: g.id, nome: g.nome }))}
            />
            {perfil.nivel_acesso === "gestor" && <div className="mt-6 border-t border-slate-200 pt-4"><ExcluirRegistro id={r.id} /></div>}
          </section>
        )}
      </div>
    </>
  );
}
