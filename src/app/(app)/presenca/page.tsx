import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { ehDataISO, ehDiaUtil, ehUUID, hojeISO, parseISO, somarDias } from "@/lib/formato";
import { ROTULO_FUNCAO, type Funcao } from "@/lib/rotulos";
import { LinhaPresenca, type RegistroPresenca } from "./linha";
import { FormExpediente } from "./expediente";
import { DataAuto } from "@/components/data-auto";
import { dataBR } from "@/lib/formato";
import { marcarPresentes } from "./actions";

export const metadata = { title: "Presença" };

type Colab = { id: string; nome_completo: string; funcao: Funcao; equipe_id: string | null; equipe: { nome: string } | null };

export default async function PresencaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) redirect("/presenca/relatorio");
  const sp = await searchParams;
  const hoje = hojeISO();
  const data = ehDataISO(sp.data) ? sp.data : hoje;
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const gestor = perfil.nivel_acesso === "gestor";

  let qc = supabase
    .from("colaboradores")
    .select("id, nome_completo, funcao, equipe_id, equipe:equipe_id(nome)")
    .eq("ativo", true)
    .order("nome_completo");
  if (equipe) qc = qc.eq("equipe_id", equipe);
  // Presença é do time: gestores e supervisores (e quem está lançando) não entram na lista
  qc = qc.neq("id", perfil.id).not("funcao", "in", "(gestor,supervisor)");

  const [{ data: colabsRaw }, { data: pres }, { data: equipes }, { data: cfg }] = await Promise.all([
    qc,
    supabase.from("presencas").select("colaborador_id, status, hora_entrada, hora_saida, justificativa, observacoes_gestor").eq("data", data),
    supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("configuracoes").select("hora_entrada, tolerancia_minutos").eq("id", 1).maybeSingle(),
  ]);
  const colabs = (colabsRaw ?? []) as unknown as Colab[];
  const porColab = new Map((pres ?? []).map((p) => [p.colaborador_id, p as NonNullable<RegistroPresenca>]));
  // Daily do dia: o primeiro encontro ativo da Rotina do time neste dia da semana
  const diaSemana = ((parseISO(data).getDay() + 6) % 7) + 1;
  const { data: ritual } = await supabase.from("rituais").select("id, titulo, hora").eq("ativo", true).eq("dia_semana", diaSemana).order("hora").limit(1).maybeSingle();
  const { data: naDaily } = ritual
    ? await supabase.from("ritual_presencas").select("colaborador_id, status").eq("ritual_id", ritual.id).eq("data", data)
    : { data: [] as { colaborador_id: string; status: string }[] };
  const statusDaily = new Map((naDaily ?? []).map((r) => [r.colaborador_id, r.status]));
  const nomeDaily = ritual ? `${ritual.titulo} das ${String(ritual.hora).slice(0, 5)}` : null;
  const conta = (s: string) => colabs.filter((c) => porColab.get(c.id)?.status === s).length;
  const semRegistro = colabs.filter((c) => !porColab.has(c.id));
  const tituloData = parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const link = (d: string) => `/presenca?data=${d}${equipe ? `&equipe=${equipe}` : ""}`;

  return (
    <>
      <Cabecalho
        titulo="Presença"
        descricao={tituloData.charAt(0).toUpperCase() + tituloData.slice(1)}
        acoes={<Link href="/presenca/relatorio" className="botao-secundario">Relatório de presença</Link>}
      />

      <form method="get" className="cartao mb-4 flex flex-wrap items-end gap-3 p-4">
        <Link href={link(somarDias(data, -1))} className="botao-secundario" aria-label="Dia anterior">‹</Link>
        <div>
          <label htmlFor="data" className="rotulo">Data</label>
          <DataAuto valor={data} max={somarDias(hoje, 30)} />
        </div>
        <Link href={link(somarDias(data, 1))} className="botao-secundario" aria-label="Próximo dia">›</Link>
        <div>
          <label htmlFor="equipe" className="rotulo">Equipe</label>
          <select id="equipe" name="equipe" defaultValue={equipe} className="campo">
            <option value="">Todas</option>
            {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </div>
        <button className="botao-secundario">Ver</button>
        {data !== hoje && <Link href="/presenca" className="botao-secundario">Hoje</Link>}
      </form>

      {data !== hoje && (
        <p className="mb-4 rounded-lg border border-marca-600 bg-marca-50 px-3 py-2 text-sm font-semibold">
          Atenção: você está lançando a presença de {data < hoje ? "um dia que já passou" : "um dia futuro"} ({dataBR(data)}), não de hoje.{" "}
          <Link href="/presenca" className="underline">Ir para hoje</Link>
        </p>
      )}
      {!ehDiaUtil(data) && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Fim de semana: os registros são salvos, mas dias sem registro no fim de semana não geram alerta.</p>}

      <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Equipe", colabs.length, "text-slate-900"],
          ["Presentes", conta("presente"), "text-emerald-700"],
          ["Atrasados", conta("atrasado"), "text-amber-700"],
          ["Ausentes", conta("ausente"), "text-red-700"],
          ["Justificadas / folga", conta("justificada") + conta("folga"), "text-slate-700"],
          ["Sem registro", semRegistro.length, semRegistro.length ? "text-amber-700" : "text-slate-900"],
        ].map(([t, v, cor]) => (
          <div key={t as string} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
            <p className={`text-2xl font-bold ${cor}`}>{v}</p>
          </div>
        ))}
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {semRegistro.length > 0 ? (
          <form action={marcarPresentes}>
            <input type="hidden" name="data" value={data} />
            {ritual && <input type="hidden" name="ritual_id" value={ritual.id} />}
            {semRegistro.map((c) => <input key={c.id} type="hidden" name="ids" value={c.id} />)}
            <button className="botao-primario">Marcar os {semRegistro.length} sem registro como presentes{ritual ? " na daily" : ""}</button>
          </form>
        ) : (
          <p className="text-sm font-medium text-emerald-700">Todos com presença registrada neste dia.</p>
        )}
        {cfg && (
          <p className="text-sm text-slate-500">
            Expediente às {cfg.hora_entrada.slice(0, 5)} com {cfg.tolerancia_minutos} min de tolerância. Entrada depois disso vira atraso automaticamente.
          </p>
        )}
      </div>

      {colabs.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhum colaborador ativo {equipe ? "nesta equipe" : "para registrar"}.{" "}
          {gestor && <Link href="/equipe/novo" className="font-semibold text-marca-700 hover:underline">Cadastrar colaborador</Link>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {colabs.map((c) => (
            <LinhaPresenca
              key={`${c.id}-${data}`}
              colaborador={{ id: c.id, nome: c.nome_completo, detalhe: `${ROTULO_FUNCAO[c.funcao]}${c.equipe ? " · " + c.equipe.nome : ""}` }}
              data={data}
              registro={porColab.get(c.id) ?? null}
              ritualId={ritual?.id ?? null}
              nomeDaily={nomeDaily}
              statusDaily={statusDaily.get(c.id) ?? null}
            />
          ))}
        </div>
      )}

      {gestor && cfg && (
        <section className="cartao mt-8 p-4">
          <h2 className="mb-3 font-bold">Horário de expediente</h2>
          <FormExpediente hora={cfg.hora_entrada} tolerancia={cfg.tolerancia_minutos} />
        </section>
      )}
    </>
  );
}
