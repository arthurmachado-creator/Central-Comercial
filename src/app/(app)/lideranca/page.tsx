import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataBR, ehUUID, hojeISO, somarDias } from "@/lib/formato";
import { ROTULO_REGISTRO, ROTULO_STATUS_REGISTRO, TIPOS_REGISTRO } from "@/lib/rotulos";

export const metadata = { title: "Gestão do líder" };

type Registro = {
  id: string; colaborador_id: string; tipo: string; titulo: string; prazo: string | null; status: string; criado_em: string;
  visivel_colaborador: boolean; colaborador: { nome_completo: string } | null;
};

const corTipo = (t: string) =>
  t === "reconhecimento" ? "selo-verde" : t === "advertencia" ? "selo-vermelho" : t === "plano_acao" || t === "pdi" ? "selo-azul" : t === "ponto_melhoria" ? "selo-amarelo" : "selo-cinza";

export default async function LiderancaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const lider = ehLider(perfil);
  const hoje = hojeISO();
  const tipo = TIPOS_REGISTRO.some((t) => t[0] === sp.tipo) ? sp.tipo! : "";
  const situacao = ["abertos", "vencidos", "concluidos", "todos"].includes(sp.situacao ?? "") ? sp.situacao! : "abertos";
  const pessoa = ehUUID(sp.pessoa) ? sp.pessoa : "";

  let q = supabase
    .from("registros_lider")
    .select("id, colaborador_id, tipo, titulo, prazo, status, criado_em, visivel_colaborador, colaborador:colaborador_id(nome_completo)")
    .order("criado_em", { ascending: false })
    .limit(300);
  if (tipo) q = q.eq("tipo", tipo);
  if (pessoa) q = q.eq("colaborador_id", pessoa);
  if (situacao === "abertos") q = q.in("status", ["aberto", "em_andamento"]);
  if (situacao === "vencidos") q = q.in("status", ["aberto", "em_andamento"]).lt("prazo", hoje);
  if (situacao === "concluidos") q = q.eq("status", "concluido");

  const [{ data: raw }, { data: resumo }, { data: pessoas }] = await Promise.all([
    q,
    supabase.rpc("resumo_lideranca", { p_data: hoje }),
    lider ? supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).neq("id", perfil.id).order("nome_completo") : Promise.resolve({ data: [] }),
  ]);
  const registros = (raw ?? []) as unknown as Registro[];
  const r = (resumo ?? {}) as Record<string, number>;
  const vencido = (x: Registro) => x.prazo && x.prazo < hoje && (x.status === "aberto" || x.status === "em_andamento");
  const vencePerto = (x: Registro) => x.prazo && x.prazo >= hoje && x.prazo <= somarDias(hoje, 7) && (x.status === "aberto" || x.status === "em_andamento");
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(tipo ? { tipo } : {}), ...(pessoa ? { pessoa } : {}), situacao, ...extra });
    return `/lideranca?${p.toString()}`;
  };

  return (
    <>
      <Cabecalho
        titulo={lider ? "Gestão do líder" : "Meu desenvolvimento"}
        descricao={lider ? "Feedbacks, reconhecimentos, pontos de melhoria, advertências, planos de ação e PDI de cada pessoa." : "Feedbacks, planos e PDI que seu líder registrou para você."}
        acoes={lider && <Link href="/lideranca/novo" className="botao-primario">Novo registro</Link>}
      />
      {sp.excluido && <div className="mb-4"><Aviso tipo="sucesso">Registro excluído.</Aviso></div>}

      {lider && (
        <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Em aberto", r.abertos, "text-slate-900", qs({ situacao: "abertos" })],
            ["Vencidos", r.vencidos, r.vencidos ? "text-red-700" : "text-slate-900", qs({ situacao: "vencidos" })],
            ["Vencem em 7 dias", r.vencem_7_dias, r.vencem_7_dias ? "text-amber-700" : "text-slate-900", qs({ situacao: "abertos" })],
            ["Concluídos (30 dias)", r.concluidos_30_dias, "text-emerald-700", qs({ situacao: "concluidos" })],
            ["Feedbacks (30 dias)", r.feedbacks_30_dias, "text-slate-900", qs({ situacao: "todos" })],
          ].map(([t, v, cor, href]) => (
            <Link key={t as string} href={href as string} className="cartao p-3 hover:border-marca-600">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
              <p className={`font-display text-3xl ${cor}`}>{v ?? 0}</p>
            </Link>
          ))}
        </section>
      )}

      <form method="get" className="cartao mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="situacao" className="rotulo">Situação</label>
          <select id="situacao" name="situacao" defaultValue={situacao} className="campo">
            <option value="abertos">Em aberto</option>
            <option value="vencidos">Vencidos</option>
            <option value="concluidos">Concluídos</option>
            <option value="todos">Todos</option>
          </select>
        </div>
        <div>
          <label htmlFor="tipo" className="rotulo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={tipo} className="campo">
            <option value="">Todos</option>
            {TIPOS_REGISTRO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        {lider && (
          <div>
            <label htmlFor="pessoa" className="rotulo">Colaborador</label>
            <select id="pessoa" name="pessoa" defaultValue={pessoa} className="campo">
              <option value="">Todos</option>
              {(pessoas ?? []).map((p) => <option key={p.id} value={p.id}>{p.nome_completo}</option>)}
            </select>
          </div>
        )}
        <div className="flex items-end"><button className="botao-secundario">Filtrar</button></div>
      </form>

      {registros.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhum registro {situacao === "abertos" ? "em aberto" : situacao === "vencidos" ? "vencido" : situacao === "concluidos" ? "concluído" : ""}{tipo || pessoa ? " com esses filtros" : ""}.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {registros.map((x) => (
            <li key={x.id}>
              <Link href={`/lideranca/${x.id}`} className={`cartao flex flex-wrap items-center gap-3 p-4 hover:border-marca-600 ${vencido(x) ? "border-l-4 border-l-red-500" : vencePerto(x) ? "border-l-4 border-l-amber-400" : ""}`}>
                <span className={corTipo(x.tipo)}>{ROTULO_REGISTRO[x.tipo]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900">{x.titulo}</span>
                  <span className="block text-xs text-slate-500">
                    {lider ? `${x.colaborador?.nome_completo ?? "—"} · ` : ""}registrado em {dataBR(x.criado_em)}{!x.visivel_colaborador ? " · só líderes veem" : ""}
                  </span>
                </span>
                {x.prazo && (
                  <span className={vencido(x) ? "selo-vermelho" : vencePerto(x) ? "selo-amarelo" : "selo-cinza"}>
                    {vencido(x) ? "Venceu em " : "Prazo "}{dataBR(x.prazo)}
                  </span>
                )}
                <span className={x.status === "concluido" ? "selo-verde" : x.status === "cancelado" ? "selo-cinza" : "selo-azul"}>{ROTULO_STATUS_REGISTRO[x.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
