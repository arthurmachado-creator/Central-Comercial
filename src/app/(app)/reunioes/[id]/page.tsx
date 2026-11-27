import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataDoTimestamp, dataBR, ehUUID, horaDoTimestamp, moeda, parseISO } from "@/lib/formato";
import { ROTULO_RESULTADO, ROTULO_STATUS_REUNIAO, SELO_STATUS } from "@/lib/rotulos";
import { diretorio } from "@/lib/pessoas";
import { FormReuniao } from "../form-reuniao";
import { FormResultado, FormRemarcar, ExcluirReuniao } from "./formularios";
import { ExcluirVenda } from "@/app/(app)/vendas/excluir-venda";
import { mudarStatus } from "../actions";

export const metadata = { title: "Reunião" };

const RAPIDOS = [
  ["agendada", "Agendada"],
  ["confirmada", "Confirmada"],
  ["realizada", "Realizada"],
  ["no_show", "No-show"],
  ["cancelada", "Cancelada"],
] as const;

export default async function ReuniaoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  if (!ehUUID(id)) notFound();
  const sp = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const { data: r } = await supabase.from("reunioes").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [time, { data: clientes }, { data: motivos }, { data: filhas }] = await Promise.all([
    diretorio(supabase),
    supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("motivos_perda").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("reunioes").select("id, data_hora, status").eq("reuniao_origem_id", r.reuniao_origem_id ?? r.id).order("data_hora"),
  ]);
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const data = dataDoTimestamp(r.data_hora);
  const hora = horaDoTimestamp(r.data_hora);
  const encerrada = r.status === "remarcada";

  return (
    <>
      <Cabecalho
        titulo={r.lead_nome}
        descricao={`${r.empresa ? r.empresa + " · " : ""}${parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} às ${hora}`}
        acoes={r.resultado === "venda" ? <Link href={`/vendas${r.closer_id ? `?pessoa=${r.closer_id}` : ""}`} className="botao-secundario">Voltar para Vendas</Link> : <Link href={`/reunioes?data=${data}`} className="botao-secundario">Voltar à agenda</Link>}
      />
      {sp.criada && <div className="mb-4"><Aviso tipo="sucesso">Reunião agendada. Ela já aparece na agenda e nos indicadores do SDR.</Aviso></div>}
      {sp.remarcada && <div className="mb-4"><Aviso tipo="sucesso">Reunião remarcada. Esta é a nova reunião.</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="cartao p-3"><p className="rotulo">Status</p><span className={SELO_STATUS[r.status]}>{ROTULO_STATUS_REUNIAO[r.status]}</span></div>
        <div className="cartao p-3"><p className="rotulo">Resultado</p><p className="font-semibold">{ROTULO_RESULTADO[r.resultado] || "Pendente"}{r.resultado === "venda" ? ` · ${moeda(r.valor)}` : ""}</p></div>
        <div className="cartao p-3"><p className="rotulo">SDR</p><p className="font-semibold">{r.sdr_id ? nome.get(r.sdr_id) ?? "—" : "—"}</p></div>
        <div className="cartao p-3"><p className="rotulo">Vendedor</p><p className="font-semibold">{r.closer_id ? nome.get(r.closer_id) ?? "—" : "A definir"}</p></div>
        <div className="cartao p-3"><p className="rotulo">Agendada em</p><p className="font-semibold">{dataBR(r.agendada_em)}</p></div>
      </section>

      {r.reuniao_origem_id && (
        <p className="mb-4 text-sm text-slate-500">
          Esta reunião é uma remarcação. <Link href={`/reunioes/${r.reuniao_origem_id}`} className="font-semibold text-marca-700 hover:underline">Ver a original</Link>
        </p>
      )}
      {encerrada && (filhas ?? []).length > 0 && (
        <p className="mb-4 text-sm text-slate-500">
          Remarcada para:{" "}
          {(filhas ?? []).map((f) => (
            <Link key={f.id} href={`/reunioes/${f.id}`} className="mr-2 font-semibold text-marca-700 hover:underline">{dataBR(f.data_hora)} {horaDoTimestamp(f.data_hora)}</Link>
          ))}
        </p>
      )}

      {!encerrada && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-3 font-display text-xl uppercase tracking-wide">Status da reunião</h2>
          <div className="flex flex-wrap gap-2">
            {RAPIDOS.map(([v, l]) => (
              <form key={v} action={mudarStatus}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={v} />
                <button aria-pressed={r.status === v} className={`rounded-full border px-4 py-2 text-sm font-bold ${r.status === v ? "border-marca-600 bg-marca-600 text-tinta" : "border-slate-300 text-slate-600 hover:border-slate-500 hover:text-slate-900"}`}>
                  {l}
                </button>
              </form>
            ))}
          </div>
          {r.status !== "realizada" && r.resultado !== "pendente" && <p className="mt-2 text-xs text-slate-500">Ao sair de “Realizada”, o resultado volta para pendente.</p>}
        </section>
      )}

      {!encerrada && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-3 font-display text-xl uppercase tracking-wide">Resultado da reunião</h2>
          <FormResultado id={r.id} inicial={{ resultado: r.resultado, proposta_enviada: r.proposta_enviada, valor: r.valor, motivo_perda_id: r.motivo_perda_id }} motivos={motivos ?? []} />
        </section>
      )}

      {!encerrada && r.status !== "realizada" && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-3 font-display text-xl uppercase tracking-wide">Remarcar</h2>
          <FormRemarcar id={r.id} />
        </section>
      )}

      <section className="cartao p-5">
        <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Dados da reunião</h2>
        <FormReuniao
          valores={{
            id: r.id, lead_nome: r.lead_nome, empresa: r.empresa, lead_email: r.lead_email, lead_telefone: r.lead_telefone,
            cliente_id: r.cliente_id, sdr_id: r.sdr_id, closer_id: r.closer_id, data, hora, observacoes: r.observacoes,
          }}
          sdrs={time.filter((t) => t.funcao === "sdr")}
          vendedores={time.filter((t) => t.funcao === "closer" || t.funcao === "vendedor")}
          clientes={clientes ?? []}
        />
        {ehLider(perfil) && <div className="mt-6 border-t border-slate-200 pt-4">{r.resultado === "venda" ? <ExcluirVenda id={r.id} grande depois={`/vendas?excluida=1${r.closer_id ? `&pessoa=${r.closer_id}` : ""}`} /> : <ExcluirReuniao id={r.id} />}</div>}
      </section>
    </>
  );
}
