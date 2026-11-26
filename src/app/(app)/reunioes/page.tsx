import Link from "next/link";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataDoTimestamp, ehDataISO, ehUUID, hojeISO, horaDoTimestamp, intervalo, moeda, parseISO, pct, somarDias, timestampBR, type Periodo } from "@/lib/formato";
import { ROTULO_RESULTADO, ROTULO_STATUS_REUNIAO, SELO_STATUS } from "@/lib/rotulos";
import { diretorio } from "@/lib/pessoas";

export const metadata = { title: "Reuniões" };

type Reuniao = {
  id: string; lead_nome: string; empresa: string | null; data_hora: string; agendada_em: string; status: string; resultado: string;
  valor: number | null; sdr_id: string | null; closer_id: string | null; cliente_id: string | null; reuniao_origem_id: string | null;
};

export default async function ReunioesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "mes" ? sp.periodo : "semana";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const status = sp.status && ROTULO_STATUS_REUNIAO[sp.status] ? sp.status : "";
  const pessoa = ehUUID(sp.pessoa) ? sp.pessoa : "";
  const cliente = ehUUID(sp.cliente) ? sp.cliente : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);

  let q = supabase
    .from("reunioes")
    .select("id, lead_nome, empresa, data_hora, agendada_em, status, resultado, valor, sdr_id, closer_id, cliente_id, reuniao_origem_id")
    .gte("data_hora", timestampBR(inicio, "00:00"))
    .lt("data_hora", timestampBR(somarDias(fim, 1), "00:00"))
    .order("data_hora");
  if (status) q = q.eq("status", status);
  if (pessoa) q = q.or(`sdr_id.eq.${pessoa},closer_id.eq.${pessoa}`);
  if (cliente) q = q.eq("cliente_id", cliente);
  let qa = supabase.from("reunioes").select("id", { count: "exact", head: true }).gte("agendada_em", inicio).lte("agendada_em", fim).is("reuniao_origem_id", null);
  if (pessoa) qa = qa.eq("sdr_id", pessoa);
  if (cliente) qa = qa.eq("cliente_id", cliente);

  const [{ data: raw }, { count: agendadasNoPeriodo }, time, { data: clientes }] = await Promise.all([
    q,
    qa,
    diretorio(supabase),
    supabase.from("clientes").select("id, nome").order("nome"),
  ]);
  const reunioes = (raw ?? []) as Reuniao[];
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const nomeCliente = new Map((clientes ?? []).map((c) => [c.id, c.nome]));
  const conta = (s: string) => reunioes.filter((r) => r.status === s).length;
  const realizadas = conta("realizada");
  const ns = conta("no_show");
  const porDia = new Map<string, Reuniao[]>();
  reunioes.forEach((r) => {
    const d = dataDoTimestamp(r.data_hora);
    porDia.set(d, [...(porDia.get(d) ?? []), r]);
  });
  const passo = periodo === "dia" ? 1 : periodo === "semana" ? 7 : 31;
  const qs = (d: string) => `/reunioes?periodo=${periodo}&data=${d}${status ? `&status=${status}` : ""}${pessoa ? `&pessoa=${pessoa}` : ""}${cliente ? `&cliente=${cliente}` : ""}`;
  const hoje = hojeISO();

  return (
    <>
      <Cabecalho titulo="Agenda de reuniões" descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} acoes={<Link href="/reunioes/nova" className="botao-primario">Agendar reunião</Link>} />
      {sp.excluida && <div className="mb-4"><Aviso tipo="sucesso">Reunião excluída.</Aviso></div>}

      <form method="get" className="cartao mb-4 grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-7">
        <div>
          <label htmlFor="periodo" className="rotulo">Período</label>
          <select id="periodo" name="periodo" defaultValue={periodo} className="campo">
            <option value="dia">Dia</option><option value="semana">Semana</option><option value="mes">Mês</option>
          </select>
        </div>
        <div>
          <label htmlFor="data" className="rotulo">Data</label>
          <input id="data" name="data" type="date" defaultValue={data} className="campo" />
        </div>
        <div>
          <label htmlFor="status" className="rotulo">Status</label>
          <select id="status" name="status" defaultValue={status} className="campo">
            <option value="">Todos</option>
            {Object.entries(ROTULO_STATUS_REUNIAO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="pessoa" className="rotulo">SDR ou vendedor</label>
          <select id="pessoa" name="pessoa" defaultValue={pessoa} className="campo">
            <option value="">Todos</option>
            {time.filter((t) => ["sdr", "closer", "vendedor"].includes(t.funcao)).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cliente" className="rotulo">Cliente</label>
          <select id="cliente" name="cliente" defaultValue={cliente} className="campo">
            <option value="">Todos</option>
            {(clientes ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button className="botao-primario w-full">Filtrar</button>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs(somarDias(data, -passo))} className="botao-secundario">‹ Anterior</Link>
        <Link href={qs(hoje)} className="botao-secundario">Hoje</Link>
        <Link href={qs(somarDias(data, passo))} className="botao-secundario">Próximo ›</Link>
      </div>

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          ["Agendadas no período", agendadasNoPeriodo ?? 0, "Pela data em que o SDR marcou"],
          ["Na agenda", reunioes.length, "Reuniões com data no período"],
          ["Realizadas", realizadas, ""],
          ["No-show", ns, ""],
          ["Canceladas", conta("cancelada"), `${conta("remarcada")} remarcadas`],
          ["Comparecimento", pct(realizadas + ns ? Math.round((realizadas / (realizadas + ns)) * 1000) / 10 : null), "Realizadas ÷ (realizadas + no-show)"],
          ["Vendas", reunioes.filter((r) => r.resultado === "venda").length, moeda(reunioes.filter((r) => r.resultado === "venda").reduce((a, r) => a + Number(r.valor ?? 0), 0))],
        ].map(([t, v, s]) => (
          <div key={t as string} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</p>
            <p className="font-display text-3xl text-slate-900">{v}</p>
            {s && <p className="text-[11px] text-slate-500">{s}</p>}
          </div>
        ))}
      </section>

      {reunioes.length === 0 ? (
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhuma reunião neste período{status || pessoa || cliente ? " com esses filtros" : ""}. <Link href="/reunioes/nova" className="font-semibold text-marca-700 hover:underline">Agendar reunião</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {[...porDia.entries()].map(([dia, lista]) => (
            <section key={dia} className="cartao overflow-hidden">
              <h2 className={`border-b border-slate-200 px-4 py-2 font-display text-lg uppercase tracking-wide ${dia === hoje ? "text-marca-600" : "text-slate-900"}`}>
                {parseISO(dia).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}{dia === hoje ? " · hoje" : ""}
              </h2>
              <ul className="divide-y divide-slate-200">
                {lista.map((r) => (
                  <li key={r.id}>
                    <Link href={`/reunioes/${r.id}`} className="grid gap-2 px-4 py-3 hover:bg-slate-50 sm:grid-cols-[70px_1fr_auto] sm:items-center">
                      <span className="font-display text-xl text-slate-900">{horaDoTimestamp(r.data_hora)}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{r.lead_nome}{r.empresa ? <span className="font-normal text-slate-500"> · {r.empresa}</span> : null}</span>
                        <span className="block truncate text-xs text-slate-500">
                          SDR: {r.sdr_id ? nome.get(r.sdr_id) ?? "—" : "—"} · Vendedor: {r.closer_id ? nome.get(r.closer_id) ?? "—" : "a definir"}
                          {r.cliente_id ? ` · ${nomeCliente.get(r.cliente_id) ?? ""}` : ""}
                          {r.reuniao_origem_id ? " · remarcação" : ""}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-2 sm:justify-end">
                        {ROTULO_RESULTADO[r.resultado] && (
                          <span className={r.resultado === "venda" ? "selo-verde" : r.resultado === "perdida" || r.resultado === "sem_fit" ? "selo-vermelho" : "selo-amarelo"}>
                            {ROTULO_RESULTADO[r.resultado]}{r.resultado === "venda" && r.valor ? ` · ${moeda(r.valor)}` : ""}
                          </span>
                        )}
                        <span className={SELO_STATUS[r.status]}>{ROTULO_STATUS_REUNIAO[r.status]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
