import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { dataBR, ehDataISO, ehUUID, hojeISO, intervalo, moeda, num, pct, type Periodo } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_RESULTADO, type Funcao } from "@/lib/rotulos";
import { diretorio } from "@/lib/pessoas";
import { MetaBarra } from "@/components/meta-barra";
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

  const [{ data: raw, error }, { data: motivosRaw }, { data: negociacoes }, { data: equipes }, time] = await Promise.all([
    supabase.rpc("desempenho_vendas", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    supabase.from("reunioes").select("id, lead_nome, empresa, resultado, valor, data_hora, closer_id").in("resultado", ["em_negociacao", "proposta_enviada"]).order("data_hora", { ascending: false }).limit(80),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
    diretorio(supabase),
  ]);
  const todos = ((raw ?? []) as Linha[]).sort((a, b) => Number(b.faturamento) - Number(a.faturamento) || b.vendas - a.vendas);
  // Vendedor escolhido no filtro (closer/vendedor vê sempre o próprio)
  const pessoa = lider ? (ehUUID(sp.pessoa) && todos.some((l) => l.colaborador_id === sp.pessoa) ? sp.pessoa! : "") : perfil.id;
  const linhas = pessoa ? todos.filter((l) => l.colaborador_id === pessoa) : todos;
  const idsVend = linhas.map((l) => l.colaborador_id);
  const hoje = hojeISO();
  const fimCalc = fim > hoje && inicio <= hoje ? hoje : fim;
  const nenhum = ["00000000-0000-0000-0000-000000000000"];

  // Reuniões do período dos vendedores do filtro (para gráficos e motivos individuais)
  const [{ data: reunRaw }, { data: motivosTab }, { data: metaTime }, { data: metaInd }, { data: metaIndPeriodo }, { data: metaIndAteHoje }] = await Promise.all([
    supabase
      .from("reunioes")
      .select("data_hora, status, resultado, valor, proposta_enviada, motivo_perda_id, closer_id, lead_nome, empresa")
      .in("closer_id", idsVend.length ? idsVend : nenhum)
      .gte("data_hora", timestampBR(inicio, "00:00"))
      .lt("data_hora", timestampBR(somarDias(fim, 1), "00:00")),
    supabase.from("motivos_perda").select("id, nome"),
    supabase.from("metas_painel").select("valor").eq("chave", "vendas_faturamento").maybeSingle(),
    pessoa
      ? supabase.from("metas").select("valor, vigencia_fim").eq("escopo", "individual").eq("colaborador_id", pessoa).eq("metrica", "faturamento").eq("periodo", "mensal").lte("vigencia_inicio", hoje).order("vigencia_inicio", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    pessoa ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "faturamento", p_inicio: inicio, p_fim: fim }) : Promise.resolve({ data: null }),
    pessoa && fimCalc !== fim ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "faturamento", p_inicio: inicio, p_fim: fimCalc }) : Promise.resolve({ data: null }),
  ]);
  const reun = (reunRaw ?? []) as { data_hora: string; status: string; resultado: string; valor: number | null; proposta_enviada: boolean; motivo_perda_id: string | null; closer_id: string; lead_nome: string | null; empresa: string | null }[];
  const nomeMotivo = new Map(((motivosTab ?? []) as { id: string; nome: string }[]).map((m) => [m.id, m.nome]));
  const motivosPessoa = new Map<string, number>();
  reun.filter((r) => r.resultado === "perdida").forEach((r) => {
    const n = r.motivo_perda_id ? nomeMotivo.get(r.motivo_perda_id) ?? "Sem motivo" : "Sem motivo";
    motivosPessoa.set(n, (motivosPessoa.get(n) ?? 0) + 1);
  });
  const motivos = pessoa
    ? [...motivosPessoa.entries()].map(([motivo, quantidade]) => ({ motivo, quantidade })).sort((a, b) => b.quantidade - a.quantidade)
    : ((motivosRaw ?? []) as { motivo: string; quantidade: number }[]);

  // Pizza 1: faturamento por vendedor (time) ou por cliente (vendedor escolhido)
  const fatPorCliente = new Map<string, number>();
  reun.filter((r) => r.resultado === "venda").forEach((r) => {
    const k = r.empresa || r.lead_nome || "Sem nome";
    fatPorCliente.set(k, (fatPorCliente.get(k) ?? 0) + Number(r.valor ?? 0));
  });
  const agrupar = (pares: [string, number][], max = 6) => {
    const ord = pares.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const topo = ord.slice(0, max).map(([rotulo, valor]) => ({ rotulo, valor }));
    const resto = ord.slice(max).reduce((a, [, v]) => a + v, 0);
    return resto > 0 ? [...topo, { rotulo: "Outros", valor: resto, cor: C.cinza }] : topo;
  };
  const fatias1 = pessoa
    ? agrupar([...fatPorCliente.entries()])
    : agrupar(linhas.map((l) => [l.nome, Number(l.faturamento)] as [string, number]));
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
  const metaMensal = pessoa ? metaMensalInd : metaTime ? Number(metaTime.valor) : null;
  // Meta cheia do período (ex.: o mês inteiro) e quanto já deveria ter sido feito até hoje
  const metaPeriodo = pessoa ? (metaIndPeriodo != null ? Number(metaIndPeriodo) : null) : metaDoPeriodo(metaMensal, inicio, fim);
  const esperado = fimCalc === fim ? null : pessoa ? (metaIndAteHoje != null ? Number(metaIndAteHoje) : null) : metaDoPeriodo(metaMensal, inicio, fimCalc);
  const nomePessoa = pessoa ? todos.find((l) => l.colaborador_id === pessoa)?.nome ?? "" : "";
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
            {(lider || perfil.funcao === "closer" || perfil.funcao === "vendedor") && (
              <Link href={`/vendas/registrar${pessoa ? `?pessoa=${pessoa}` : ""}`} className="botao-primario">Registrar venda</Link>
            )}
          </>
        } />
      {sp.registrada && <div className="mb-4"><Aviso tipo="sucesso">Venda registrada. Ela já está no faturamento e na meta abaixo.</Aviso></div>}
      <FiltroPeriodo caminho="/vendas" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} pessoa={lider ? pessoa : undefined} pessoas={lider ? todos.map((l) => ({ id: l.colaborador_id, nome: l.nome })).sort((a, b) => a.nome.localeCompare(b.nome)) : undefined} />
      <MetaBarra
        key={pessoa || "time"}
        titulo={pessoa ? `Faturamento · ${nomePessoa}` : "Faturamento do time"}
        explicacao={`Soma das vendas fechadas no período.`}
        realizado={t.fat}
        metaPeriodo={metaPeriodo}
        metaMensal={metaMensal}
        esperado={esperado}
        moeda
        editavel={perfil.nivel_acesso === "gestor"}
        alvo={pessoa ? { tipo: "individual", colaboradorId: pessoa, metrica: "faturamento" } : { tipo: "time", chave: "vendas_faturamento" }}
      />
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Pizza
          titulo={pessoa ? "Faturamento por cliente" : "Faturamento por vendedor"}
          subtitulo={pessoa ? "De onde veio o faturamento no período." : "Quanto cada vendedor trouxe do faturamento do período."}
          moeda
          rotuloTotal="faturado"
          itens={fatias1}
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

      <section className="cartao mb-6 overflow-hidden">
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
                    <td><Link href={`/equipe/${l.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{l.nome}</Link><span className="block text-[11px] text-slate-500">{ROTULO_FUNCAO[l.funcao]}</span></td>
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
      </section>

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
          {(negociacoes ?? []).filter((n) => !pessoa || n.closer_id === pessoa).length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nenhuma negociação ou proposta em aberto.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-200">
              {(negociacoes ?? []).filter((n) => !pessoa || n.closer_id === pessoa).map((n) => (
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
