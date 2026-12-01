import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { dataBR, ehDataISO, ehUUID, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_RESULTADO, type Funcao, ehVendedor } from "@/lib/rotulos";
import { diretorio, operacoesPorPessoa, semAcento } from "@/lib/pessoas";
import { MetaBarra } from "@/components/meta-barra";
import { MetaSemanal } from "@/components/meta-semanal";
import { ExcluirVenda } from "./excluir-venda";
import { lerMetaSemanal } from "@/lib/meta-semanal";
import { Pizza, CORES_PIZZA as C } from "@/components/graficos";
import { metaDoPeriodo } from "@/lib/metas-painel";
import { somarDias, timestampBR } from "@/lib/formato";

export const metadata = { title: "Vendas" };

type Linha = {
  colaborador_id: string; nome: string; funcao: Funcao; reunioes_recebidas: number; reunioes_realizadas: number; no_show: number;
  propostas: number; negociacoes_abertas: number; vendas: number; vendas_perdidas: number; faturamento: number;
  ticket_medio: number | null; taxa_conversao: number | null; meta_faturamento: number | null; atingimento: number | null; semaforo: string;
};

export default async function VendasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "semana" ? sp.periodo : "mes";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);
  const lider = ehLider(perfil);
  const op = (sp.op ?? "").trim().slice(0, 120);
  const naOp = (o: string | null | undefined) => !op || semAcento(o ?? "") === semAcento(op);

  // Consultas que usam a coluna "operacao" das reuniões (arquivo 0012); sem ela, seguem sem a operação
  const comOperacao = async <T,>(colunas: string, montar: (cols: string) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>) => {
    const r = await montar(`${colunas}, operacao`);
    if (r.error?.code === "42703") return ((await montar(colunas)).data ?? []) as (T & { operacao?: string | null })[];
    return (r.data ?? []) as (T & { operacao?: string | null })[];
  };

  const [{ data: raw, error }, { data: motivosRaw }, negociacoes, { data: equipes }, time, opsPorPessoa] = await Promise.all([
    supabase.rpc("desempenho_vendas", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    comOperacao<{ id: string; lead_nome: string; empresa: string | null; resultado: string; valor: number | null; data_hora: string; closer_id: string | null }>(
      "id, lead_nome, empresa, resultado, valor, data_hora, closer_id",
      (cols) => supabase.from("reunioes").select(cols).in("resultado", ["em_negociacao", "proposta_enviada"]).order("data_hora", { ascending: false }).limit(80) as never,
    ),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
    diretorio(supabase),
    operacoesPorPessoa(supabase, "closer"),
  ]);
  const todosRpc = ((raw ?? []) as Linha[]).sort((a, b) => Number(b.faturamento) - Number(a.faturamento) || b.vendas - a.vendas);
  // Vendedor escolhido no filtro (closer/vendedor vê sempre o próprio)
  const pessoa = lider ? (ehUUID(sp.pessoa) && todosRpc.some((l) => l.colaborador_id === sp.pessoa) ? sp.pessoa! : "") : perfil.id;
  const hoje = hojeISO();
  const fimCalc = fim > hoje && inicio <= hoje ? hoje : fim;
  const nenhum = ["00000000-0000-0000-0000-000000000000"];
  const idsTodos = todosRpc.map((l) => l.colaborador_id);

  // Reuniões do período de todos os vendedores (gráficos, filtro por operação e motivos)
  const [reunTodas, { data: motivosTab }, { data: metaTime }, { data: metaInd }, { data: metaIndPeriodo }, { data: metaIndAteHoje }] = await Promise.all([
    comOperacao<{ id: string; data_hora: string; status: string; resultado: string; valor: number | null; proposta_enviada: boolean; motivo_perda_id: string | null; closer_id: string; lead_nome: string | null; empresa: string | null }>(
      "id, data_hora, status, resultado, valor, proposta_enviada, motivo_perda_id, closer_id, lead_nome, empresa",
      (cols) =>
        supabase
          .from("reunioes")
          .select(cols)
          .in("closer_id", idsTodos.length ? idsTodos : nenhum)
          .gte("data_hora", timestampBR(inicio, "00:00"))
          .lt("data_hora", timestampBR(somarDias(fim, 1), "00:00")) as never,
    ),
    supabase.from("motivos_perda").select("id, nome"),
    supabase.from("metas_painel").select("valor").eq("chave", "vendas_faturamento").maybeSingle(),
    pessoa
      ? supabase.from("metas").select("valor, vigencia_fim").eq("escopo", "individual").eq("colaborador_id", pessoa).eq("metrica", "faturamento").eq("periodo", "mensal").lte("vigencia_inicio", hoje).order("vigencia_inicio", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    pessoa ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "faturamento", p_inicio: inicio, p_fim: fim }) : Promise.resolve({ data: null }),
    pessoa && fimCalc !== fim ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "faturamento", p_inicio: inicio, p_fim: fimCalc }) : Promise.resolve({ data: null }),
  ]);
  type Reun = (typeof reunTodas)[number];
  // Com operação escolhida: vendedores dessa operação (no cadastro ou com reuniões nela) e números só dela
  const recalcular = (l: Linha, rs: Reun[]): Linha => {
    const c = (f: (r: Reun) => boolean) => rs.filter(f).length;
    const real = c((r) => r.status === "realizada");
    const ven = c((r) => r.resultado === "venda");
    const fat = rs.filter((r) => r.resultado === "venda").reduce((a, r) => a + Number(r.valor ?? 0), 0);
    return {
      ...l,
      reunioes_recebidas: c((r) => r.status !== "cancelada" && r.status !== "remarcada"), reunioes_realizadas: real, no_show: c((r) => r.status === "no_show"),
      propostas: c((r) => r.proposta_enviada), negociacoes_abertas: c((r) => r.resultado === "em_negociacao" || r.resultado === "proposta_enviada"),
      vendas: ven, vendas_perdidas: c((r) => r.resultado === "perdida"), faturamento: fat,
      ticket_medio: ven ? fat / ven : null, taxa_conversao: real ? Math.round((1000 * ven) / real) / 10 : null,
      meta_faturamento: null, atingimento: null, semaforo: "sem_meta",
    };
  };
  const daOp = (id: string) => (opsPorPessoa.get(id) ?? []).some((o) => naOp(o)) || reunTodas.some((r) => r.closer_id === id && naOp(r.operacao));
  const todos = op
    ? todosRpc.filter((l) => daOp(l.colaborador_id)).map((l) => recalcular(l, reunTodas.filter((r) => r.closer_id === l.colaborador_id && naOp(r.operacao)))).sort((a, b) => b.faturamento - a.faturamento || b.vendas - a.vendas)
    : todosRpc;
  const linhas = pessoa ? todos.filter((l) => l.colaborador_id === pessoa) : todos;
  const reun = reunTodas.filter((r) => (!pessoa || r.closer_id === pessoa) && naOp(r.operacao) && todos.some((l) => l.colaborador_id === r.closer_id));
  // Operações para o filtro: as dos cadastros dos vendedores e as que aparecem nas vendas
  const opcoesOp = new Map<string, string>();
  [...idsTodos.flatMap((id) => opsPorPessoa.get(id) ?? []), ...reunTodas.map((r) => r.operacao ?? "")].filter(Boolean).forEach((o) => { if (!opcoesOp.has(semAcento(o))) opcoesOp.set(semAcento(o), o); });
  if (op && !opcoesOp.has(semAcento(op))) opcoesOp.set(semAcento(op), op);
  const vendasPeriodo = reun.filter((r) => r.resultado === "venda").sort((a, b) => b.data_hora.localeCompare(a.data_hora));
  const nomeMotivo = new Map(((motivosTab ?? []) as { id: string; nome: string }[]).map((m) => [m.id, m.nome]));
  const motivosPessoa = new Map<string, number>();
  reun.filter((r) => r.resultado === "perdida").forEach((r) => {
    const n = r.motivo_perda_id ? nomeMotivo.get(r.motivo_perda_id) ?? "Sem motivo" : "Sem motivo";
    motivosPessoa.set(n, (motivosPessoa.get(n) ?? 0) + 1);
  });
  const motivos = pessoa || op
    ?[...motivosPessoa.entries()].map(([motivo, quantidade]) => ({ motivo, quantidade })).sort((a, b) => b.quantidade - a.quantidade)
    : ((motivosRaw ?? []) as { motivo: string; quantidade: number }[]);

  // Pizza 1: por operação; com operação escolhida, por vendedor (ou por cliente, se também escolheu o vendedor)
  const somarPor = (chave: (r: Reun) => string) => {
    const m = new Map<string, number>();
    vendasPeriodo.forEach((r) => m.set(chave(r), (m.get(chave(r)) ?? 0) + Number(r.valor ?? 0)));
    return [...m.entries()];
  };
  const agrupar = (pares: [string, number][], max = 6) => {
    const ord = pares.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const topo = ord.slice(0, max).map(([rotulo, valor]) => ({ rotulo, valor }));
    const resto = ord.slice(max).reduce((a, [, v]) => a + v, 0);
    return resto > 0 ? [...topo, { rotulo: "Outros", valor: resto, cor: C.cinza }] : topo;
  };
  // Visão geral: tudo junto, sem dividir. A divisão só aparece ao filtrar vendedor e/ou operação.
  const totalVendido = vendasPeriodo.reduce((a, r) => a + Number(r.valor ?? 0), 0);
  const ordenar = (pares: [string, number][]) => pares.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  // Pizza do faturamento total: separada por vendedor
  const fatiasVendedor = agrupar(linhas.map((l) => [l.nome, Number(l.faturamento)] as [string, number]), 8);
  // Com um vendedor escolhido: quanto ele faturou em cada operação (lista simples, valor ao lado)
  const porOperacaoVendedor = pessoa && !op ? ordenar(somarPor((r) => r.operacao || "Sem operação")) : [];
  // Pizza 2: como terminaram as reuniões do período
  const cont = { venda: 0, perdida: 0, neg: 0, ns: 0, canc: 0, aguard: 0 };
  reun.forEach((r) => {
    if (r.resultado === "venda") cont.venda++;
    else if (r.resultado === "perdida") cont.perdida++;
    else if (r.status === "no_show") cont.ns++;
    else if (r.status === "cancelada" || r.status === "remarcada") cont.canc++;
    else if (r.resultado === "em_negociacao" || r.resultado === "proposta_enviada" || r.proposta_enviada) cont.neg++;
    else cont.aguard++;
  });

  const metaMensalInd = metaInd && (!metaInd.vigencia_fim || metaInd.vigencia_fim >= hoje) ? Number(metaInd.valor) : null;
  // Meta é do vendedor ou do time; filtrando por operação a barra mostra só o vendido nela
  const metaMensal = op ? null : pessoa ? metaMensalInd : metaTime ? Number(metaTime.valor) : null;
  // Meta cheia do período (ex.: o mês inteiro) e quanto já deveria ter sido feito até hoje
  const metaPeriodo = op ? null : pessoa ? (metaIndPeriodo != null ? Number(metaIndPeriodo) : null) : metaDoPeriodo(metaMensal, inicio, fim);
  const esperado = op || fimCalc === fim ? null : pessoa ? (metaIndAteHoje != null ? Number(metaIndAteHoje) : null) : metaDoPeriodo(metaMensal, inicio, fimCalc);
  const nomePessoa = pessoa ? todosRpc.find((l) => l.colaborador_id === pessoa)?.nome ?? "" : "";
  // Semana da meta semanal: a atual (recomeça toda segunda); filtrando por dia/semana, a semana escolhida
  const metaSemanal = pessoa ? await lerMetaSemanal(supabase, pessoa, periodo === "mes" ? hoje : data) : null;
  const maxMotivo = Math.max(1, ...motivos.map((m) => Number(m.quantidade)));
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const soma = (k: keyof Linha) => linhas.reduce((a, l) => a + Number(l[k] ?? 0), 0);
  const t = {
    rec: soma("reunioes_recebidas"), real: soma("reunioes_realizadas"), ns: soma("no_show"), prop: soma("propostas"), neg: soma("negociacoes_abertas"),
    ven: soma("vendas"), perd: soma("vendas_perdidas"), fat: soma("faturamento"), meta: soma("meta_faturamento"),
  };
  const taxa = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  const ating = taxa(t.fat, t.meta);

  return (
    <>
      <Cabecalho titulo={lider ? "Vendas" : "Minhas vendas"} descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} acoes={
          <>
            {lider && (
              <Link href={`/vendas/registrar-reunioes${pessoa ? `?pessoa=${pessoa}` : ""}`} className="botao-secundario">Registrar reuniões</Link>
            )}
            {(lider || ehVendedor(perfil.funcao)) && (
              <Link href={`/vendas/registrar${pessoa ? `?pessoa=${pessoa}` : ""}`} className="botao-primario">Registrar venda</Link>
            )}
          </>
        } />
      {sp.registrada && <div className="mb-4"><Aviso tipo="sucesso">Venda registrada. Ela já está no faturamento e na meta abaixo.</Aviso></div>}
      {sp.excluida && <div className="mb-4"><Aviso tipo="sucesso">Venda excluída.</Aviso></div>}
      <FiltroPeriodo caminho="/vendas" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} pessoa={lider ? pessoa : undefined} operacao={op} operacoes={[...opcoesOp.values()].sort((a, b) => a.localeCompare(b, "pt-BR"))} pessoas={lider ? todosRpc.map((l) => ({ id: l.colaborador_id, nome: l.nome })).sort((a, b) => a.nome.localeCompare(b.nome)) : undefined} />
      <MetaBarra
        key={(pessoa || "time") + op}
        titulo={pessoa || op ? ["Faturamento", pessoa && nomePessoa, op && `Operação ${op}`].filter(Boolean).join(" · ") : "Faturamento do time"}
        explicacao={op ? "Vendas desta operação no período. A meta é do vendedor e do time, por isso não aparece aqui." : "Soma das vendas fechadas no período."}
        realizado={t.fat}
        metaPeriodo={metaPeriodo}
        metaMensal={metaMensal}
        esperado={esperado}
        moeda
        editavel={perfil.nivel_acesso === "gestor" && !op}
        alvo={pessoa ? { tipo: "individual", colaboradorId: pessoa, metrica: "faturamento" } : { tipo: "time", chave: "vendas_faturamento" }}
      />
      {/* Meta semanal: só na visão individual do vendedor */}
      {metaSemanal && pessoa && <MetaSemanal key={pessoa + metaSemanal.segunda} colaboradorId={pessoa} nome={nomePessoa.split(" ")[0]} dados={metaSemanal} editavel={lider} />}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Pizza
          titulo="Faturamento total"
          subtitulo={`${num(vendasPeriodo.length)} ${vendasPeriodo.length === 1 ? "venda" : "vendas"} · ${moeda(totalVendido)}${op ? ` · operação ${op}` : ""}. Separado por vendedor.`}
          moeda
          rotuloTotal="faturado"
          itens={fatiasVendedor}
          rodape={
            porOperacaoVendedor.length > 0 && (
              <div className="mt-5">
                <p className="rotulo">Por operação</p>
                <ul className="divide-y divide-slate-200">
                  {porOperacaoVendedor.map(([rot, v]) => (
                    <li key={rot} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                      <span className="text-slate-700">{rot}</span>
                      <span className="font-semibold text-slate-900">{moeda(v)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          }
        />
        <Pizza
          titulo="Como terminaram as reuniões"
          subtitulo="Reuniões com data no período, pelo resultado."
          rotuloTotal="reuniões"
          itens={[
            { rotulo: "Vendas fechadas", valor: cont.venda, cor: C.verde },
            { rotulo: "Em negociação / proposta", valor: cont.neg, cor: C.marca },
            { rotulo: "Perdidas", valor: cont.perdida, cor: C.vermelho },
            { rotulo: "No-show", valor: cont.ns, cor: C.laranja },
            { rotulo: "Canceladas / remarcadas", valor: cont.canc, cor: C.cinza },
            { rotulo: "Aguardando resultado", valor: cont.aguard, cor: C.azul },
          ]}
        />
      </div>
      {error && <div className="mb-4"><Aviso tipo="erro">Não foi possível calcular. Confira se o arquivo 0005 do banco foi rodado no Supabase.</Aviso></div>}

      <section className="mb-6 grid gap-4 lg:grid-cols-[1fr_3fr]">
        <div className="cartao flex flex-col justify-between gap-3 p-5">
          <div>
            <p className="rotulo">Faturamento</p>
            <p className="font-display text-4xl text-slate-900">{moeda(t.fat)}</p>
            <p className="text-sm text-slate-500">{t.meta ? `Meta ${moeda(t.meta)} · ${pct(ating)}` : "Sem meta de faturamento cadastrada"}</p>
          </div>
          {t.meta > 0 && (
            <div className="h-2 rounded bg-slate-100">
              <div className={`h-full rounded ${ating! >= 100 ? "bg-emerald-500" : ating! >= 70 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${Math.min(100, ating ?? 0)}%` }} />
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Reuniões recebidas", num(t.rec), `${num(t.ns)} no-show`],
            ["Realizadas", num(t.real), `Comparecimento ${pct(taxa(t.real, t.real + t.ns))}`],
            ["Propostas enviadas", num(t.prop), `${num(t.neg)} negociações abertas`],
            ["Vendas fechadas", num(t.ven), `${num(t.perd)} perdidas`],
            ["Conversão", pct(taxa(t.ven, t.real)), "Vendas ÷ reuniões realizadas"],
            ["Ticket médio", t.ven ? moeda(t.fat / t.ven) : "—", ""],
            ["Taxa de perda", pct(taxa(t.perd, t.ven + t.perd)), "Perdidas ÷ (vendas + perdidas)"],
            ["Proposta → venda", pct(taxa(t.ven, t.prop)), ""],
          ].map(([titulo, v, s]) => (
            <div key={titulo} className="cartao p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
              <p className="font-display text-2xl text-slate-900">{v}</p>
              {s && <p className="text-[11px] text-slate-500">{s}</p>}
            </div>
          ))}
        </div>
      </section>

      {(pessoa || op) && <section className="cartao mb-6 overflow-hidden">
        <h2 className="px-4 py-3 font-display text-xl uppercase tracking-wide">Performance individual</h2>
        {linhas.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Nenhum closer ou vendedor ativo{equipe ? " nesta equipe" : ""}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th><th>Vendedor</th><th className="text-right">Recebidas</th><th className="text-right">Realizadas</th><th className="text-right">Propostas</th>
                  <th className="text-right">Negociações</th><th className="text-right">Vendas</th><th className="text-right">Perdidas</th><th className="text-right">Conversão</th>
                  <th className="text-right">Ticket médio</th><th className="text-right">Faturamento</th><th className="text-right">Meta</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={l.colaborador_id}>
                    <td className={i === 0 && Number(l.faturamento) > 0 ? "font-display text-lg text-marca-600" : "text-slate-500"}>{i + 1}</td>
                    <td><Link href={`/equipe/${l.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{l.nome}</Link><span className="block text-[11px] text-slate-500">{ROTULO_FUNCAO[l.funcao]}</span>
                      {(opsPorPessoa.get(l.colaborador_id) ?? []).length > 0 && (
                        <span className="mt-1 flex max-w-[260px] flex-wrap gap-1">
                          {(opsPorPessoa.get(l.colaborador_id) ?? []).map((o) => (
                            <Link key={o} href={`/vendas?periodo=${periodo}&data=${data}&op=${encodeURIComponent(o)}`} className={`rounded-full border px-1.5 text-[10px] font-semibold hover:border-marca-600 hover:text-marca-600 ${op && semAcento(o) === semAcento(op) ? "border-marca-600 text-marca-600" : "border-slate-300 text-slate-500"}`}>{o}</Link>
                          ))}
                        </span>
                      )}</td>
                    <td className="text-right">{num(l.reunioes_recebidas)}</td>
                    <td className="text-right">{num(l.reunioes_realizadas)}<span className="block text-[11px] text-slate-500">{num(l.no_show)} no-show</span></td>
                    <td className="text-right">{num(l.propostas)}</td>
                    <td className="text-right">{num(l.negociacoes_abertas)}</td>
                    <td className="text-right font-semibold">{num(l.vendas)}</td>
                    <td className="text-right">{num(l.vendas_perdidas)}</td>
                    <td className="text-right">{pct(l.taxa_conversao)}</td>
                    <td className="text-right">{l.ticket_medio ? moeda(l.ticket_medio) : "—"}</td>
                    <td className="text-right font-semibold">{moeda(l.faturamento)}{l.meta_faturamento ? <span className="block text-[11px] font-normal text-slate-500">meta {moeda(l.meta_faturamento)}</span> : null}</td>
                    <td className="text-right"><span className={corSemaforo(l.semaforo)}>{l.atingimento == null ? "Sem meta" : pct(l.atingimento)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {(pessoa || op) && <section className="cartao mb-6 overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <h2 className="font-display text-xl uppercase tracking-wide">Vendas fechadas</h2>
          <span className="text-xs text-slate-500">{num(vendasPeriodo.length)} no período · {moeda(vendasPeriodo.reduce((a, r) => a + Number(r.valor ?? 0), 0))}</span>
        </div>
        {vendasPeriodo.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Nenhuma venda no período{op ? " nesta operação" : ""}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Data</th><th>Cliente</th><th>Vendedor</th><th>Operação</th><th className="text-right">Valor</th>{lider && <th />}</tr></thead>
              <tbody>
                {vendasPeriodo.slice(0, 100).map((r) => (
                  <tr key={r.id}>
                    <td>{dataBR(r.data_hora)}</td>
                    <td><Link href={`/reunioes/${r.id}`} className="font-semibold text-slate-900 hover:text-marca-600">{r.lead_nome}</Link>{r.empresa && <span className="block text-[11px] text-slate-500">{r.empresa}</span>}</td>
                    <td>{nome.get(r.closer_id) ?? "—"}</td>
                    <td>{r.operacao ? <Link href={`/vendas?periodo=${periodo}&data=${data}&op=${encodeURIComponent(r.operacao)}`} className="hover:text-marca-600 hover:underline">{r.operacao}</Link> : <span className="text-slate-400">Sem operação</span>}</td>
                    <td className="text-right font-semibold">{moeda(Number(r.valor ?? 0))}</td>
                    {lider && <td className="text-right"><ExcluirVenda id={r.id} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-4 font-display text-xl uppercase tracking-wide">Motivos de perda</h2>
          {motivos.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma venda perdida no período.</p>
          ) : (
            <ul className="space-y-3">
              {motivos.map((m) => (
                <li key={m.motivo}>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-slate-700">{m.motivo}</span><strong className="text-slate-900">{num(m.quantidade)}</strong></div>
                  <div className="h-2.5 rounded bg-slate-100"><div className="h-full rounded bg-red-500" style={{ width: `${(Number(m.quantidade) / maxMotivo) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="cartao overflow-hidden">
          <h2 className="px-5 pt-5 font-display text-xl uppercase tracking-wide">Negociações abertas</h2>
          {negociacoes.filter((n) => (!pessoa || n.closer_id === pessoa) && naOp(n.operacao)).length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhuma negociação ou proposta em aberto.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-200">
              {negociacoes.filter((n) => (!pessoa || n.closer_id === pessoa) && naOp(n.operacao)).map((n) => (
                <li key={n.id}>
                  <Link href={`/reunioes/${n.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900">{n.lead_nome}{n.empresa ? <span className="font-normal text-slate-500"> · {n.empresa}</span> : null}</span>
                      <span className="block text-xs text-slate-500">{n.closer_id ? nome.get(n.closer_id) : "Sem vendedor"} · reunião em {dataBR(n.data_hora)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="selo-amarelo">{ROTULO_RESULTADO[n.resultado]}</span>
                      {n.valor ? <span className="block text-xs text-slate-500">{moeda(n.valor)}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
