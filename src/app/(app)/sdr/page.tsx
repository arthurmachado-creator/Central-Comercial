import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FiltroPeriodo, corSemaforo } from "@/components/filtro-periodo";
import { ehDataISO, ehUUID, hojeISO, intervalo, num, pct, somarDias, timestampBR, dataDoTimestamp, parseISO, type Periodo } from "@/lib/formato";
import { MetaBarra } from "@/components/meta-barra";
import { MetasSdr } from "@/components/metas-sdr";
import { lerMetasSdr } from "@/lib/metas-sdr";
import { Pizza, ColunasPorDia, CORES_PIZZA as C } from "@/components/graficos";
import { metaDoPeriodo } from "@/lib/metas-painel";

export const metadata = { title: "Painel dos SDRs" };

type Linha = {
  colaborador_id: string; nome: string; prospeccoes: number; ligacoes: number; ligacoes_atendidas: number; mensagens: number;
  contatos_efetivos: number; leads_trabalhados: number; leads_qualificados: number; reunioes_agendadas: number; reunioes_confirmadas: number;
  reunioes_realizadas: number; no_show: number; reunioes_perdidas: number; taxa_conexao: number | null; taxa_conversao: number | null;
  taxa_comparecimento: number | null; meta_prospeccoes: number | null; meta_agendadas: number | null; atingimento: number | null; semaforo: string;
};

export default async function SdrPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const periodo: Periodo = sp.periodo === "dia" || sp.periodo === "mes" ? sp.periodo : "semana";
  const data = ehDataISO(sp.data) ? sp.data : hojeISO();
  const equipe = ehUUID(sp.equipe) ? sp.equipe : "";
  const { inicio, fim, rotulo } = intervalo(periodo, data);
  const lider = ehLider(perfil);

  const [{ data: raw, error }, { data: equipes }] = await Promise.all([
    supabase.rpc("desempenho_sdr", { p_inicio: inicio, p_fim: fim, p_equipe: equipe || null }),
    lider ? supabase.from("equipes").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
  ]);
  const todos = ((raw ?? []) as Linha[])
    .map((l) => ({ ...l, ...Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v])) }) as Linha)
    .sort((a, b) => b.reunioes_agendadas - a.reunioes_agendadas || b.prospeccoes - a.prospeccoes);
  // SDR escolhido no filtro (colaborador SDR vê sempre o próprio)
  const pessoa = lider ? (ehUUID(sp.pessoa) && todos.some((l) => l.colaborador_id === sp.pessoa) ? sp.pessoa! : "") : perfil.id;
  const linhas = pessoa ? todos.filter((l) => l.colaborador_id === pessoa) : todos;
  const idsSdr = linhas.map((l) => l.colaborador_id);
  const hoje = hojeISO();
  const fimCalc = fim > hoje && inicio <= hoje ? hoje : fim;

  // Prospecção por canal e resultados por dia
  type Ativ = { data: string; prospeccoes: number; ligacoes: number; mensagens: number; contatos_efetivos: number; whatsapp?: number; email?: number; linkedin?: number };
  const consultaAtiv = (comCanais: boolean) =>
    supabase
      .from("atividades_diarias")
      .select(`data, prospeccoes, ligacoes, mensagens, contatos_efetivos${comCanais ? ", whatsapp, email, linkedin" : ""}`)
      .in("colaborador_id", idsSdr.length ? idsSdr : ["00000000-0000-0000-0000-000000000000"])
      .gte("data", inicio)
      .lte("data", fim);
  let { data: ativRaw, error: erroAtiv } = await consultaAtiv(true);
  if (erroAtiv?.code === "42703") ({ data: ativRaw } = await consultaAtiv(false));
  const ativ = (ativRaw ?? []) as unknown as Ativ[];
  const { data: reunRaw } = await supabase
    .from("reunioes")
    .select("agendada_em, data_hora, status, reuniao_origem_id")
    .in("sdr_id", idsSdr.length ? idsSdr : ["00000000-0000-0000-0000-000000000000"])
    .or(`and(agendada_em.gte.${inicio},agendada_em.lte.${fim}),and(data_hora.gte.${timestampBR(inicio, "00:00")},data_hora.lt.${timestampBR(somarDias(fim, 1), "00:00")})`);
  const reun = (reunRaw ?? []) as { agendada_em: string; data_hora: string; status: string; reuniao_origem_id: string | null }[];

  const somaAtiv = (k: keyof Ativ) => ativ.reduce((a, x) => a + Number(x[k] ?? 0), 0);
  const canais = [
    { rotulo: "Ligações", valor: somaAtiv("ligacoes"), cor: C.marca },
    { rotulo: "WhatsApp", valor: somaAtiv("whatsapp"), cor: C.verde },
    { rotulo: "E-mail", valor: somaAtiv("email"), cor: C.azul },
    { rotulo: "LinkedIn", valor: somaAtiv("linkedin"), cor: C.roxo },
    { rotulo: "Outras mensagens", valor: somaAtiv("mensagens"), cor: C.cinza },
  ];

  // Dia a dia: prospecções e reuniões feitas
  const diasPeriodo: string[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) { const g = parseISO(d).getDay(); if (g !== 0 && g !== 6) diasPeriodo.push(d); }
  const porDia = new Map(diasPeriodo.map((d) => [d, { prosp: 0, feitas: 0 }]));
  ativ.forEach((a) => { const x = porDia.get(a.data); if (x) x.prosp += a.prospeccoes; });
  reun.forEach((r) => { if (r.status === "realizada") { const x = porDia.get(dataDoTimestamp(r.data_hora)); if (x) x.feitas++; } });

  // Meta de reuniões feitas: do time (painel) ou individual do SDR escolhido
  const [{ data: metaTime }, { data: metaInd }, { data: metaIndPeriodo }, { data: metaIndAteHoje }] = await Promise.all([
    supabase.from("metas_painel").select("valor").eq("chave", "sdr_reunioes_feitas").maybeSingle(),
    pessoa
      ? supabase.from("metas").select("valor, vigencia_fim").eq("escopo", "individual").eq("colaborador_id", pessoa).eq("metrica", "reunioes_realizadas").eq("periodo", "mensal").lte("vigencia_inicio", hoje).order("vigencia_inicio", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    pessoa ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "reunioes_realizadas", p_inicio: inicio, p_fim: fim }) : Promise.resolve({ data: null }),
    pessoa && fimCalc !== fim ? supabase.rpc("meta_para", { p_colaborador: pessoa, p_metrica: "reunioes_realizadas", p_inicio: inicio, p_fim: fimCalc }) : Promise.resolve({ data: null }),
  ]);
  const metaMensalInd = metaInd && (!metaInd.vigencia_fim || metaInd.vigencia_fim >= hoje) ? Number(metaInd.valor) : null;
  const metaMensal = pessoa ? metaMensalInd : metaTime ? Number(metaTime.valor) : null;
  // Meta cheia do período (ex.: o mês inteiro) e quanto já deveria ter sido feito até hoje
  const metaPeriodo = pessoa ? (metaIndPeriodo != null ? Number(metaIndPeriodo) : null) : metaDoPeriodo(metaMensal, inicio, fim);
  const esperado = fimCalc === fim ? null : pessoa ? (metaIndAteHoje != null ? Number(metaIndAteHoje) : null) : metaDoPeriodo(metaMensal, inicio, fimCalc);
  const nomePessoa = pessoa ? todos.find((l) => l.colaborador_id === pessoa)?.nome ?? "" : "";
  // Semana e dia das metas curtas: os atuais; filtrando por dia ou semana, o dia escolhido
  const metasSdr = pessoa ? await lerMetasSdr(supabase, pessoa, periodo === "mes" ? hoje : data) : null;
  const soma = (k: keyof Linha) => linhas.reduce((a, l) => a + Number(l[k] ?? 0), 0);
  const t = {
    prosp: soma("prospeccoes"), lig: soma("ligacoes"), lat: soma("ligacoes_atendidas"), cont: soma("contatos_efetivos"),
    lq: soma("leads_qualificados"), ag: soma("reunioes_agendadas"), conf: soma("reunioes_confirmadas"), real: soma("reunioes_realizadas"), ns: soma("no_show"),
  };
  const taxa = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

  return (
    <>
      <Cabecalho
        titulo={lider ? "Painel dos SDRs" : "Minha prospecção"}
        descricao={rotulo.charAt(0).toUpperCase() + rotulo.slice(1)}
        acoes={
          <>
            <Link href="/prospeccao" className="botao-secundario">Lançar prospecção</Link>
            {lider && <Link href={`/vendas/registrar-reunioes${pessoa ? `?pessoa=${pessoa}` : ""}`} className="botao-primario">Registrar reuniões</Link>}
          </>
        }
      />
      <FiltroPeriodo caminho="/sdr" periodo={periodo} data={data} equipe={equipe} equipes={lider ? equipes ?? [] : undefined} pessoa={lider ? pessoa : undefined} pessoas={lider ? todos.map((l) => ({ id: l.colaborador_id, nome: l.nome })).sort((a, b) => a.nome.localeCompare(b.nome)) : undefined} />
      <MetaBarra
        key={pessoa || "time"}
        titulo={pessoa ? `Reuniões feitas · ${nomePessoa}` : "Reuniões feitas pelo time de SDRs"}
        explicacao={`Conta só as reuniões que aconteceram; no-show não entra.`}
        realizado={t.real}
        metaPeriodo={metaPeriodo}
        metaMensal={metaMensal}
        esperado={esperado}
        editavel={perfil.nivel_acesso === "gestor"}
        alvo={pessoa ? { tipo: "individual", colaboradorId: pessoa, metrica: "reunioes_realizadas" } : { tipo: "time", chave: "sdr_reunioes_feitas" }}
      />
      {/* Metas semanal e diária: só na visão individual do SDR */}
      {metasSdr && pessoa && <MetasSdr key={pessoa + metasSdr.dia.data} colaboradorId={pessoa} nome={nomePessoa.split(" ")[0]} dados={metasSdr} editavel={lider} />}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Pizza titulo="Prospecção por canal" subtitulo="Quanto de cada canal foi usado para abordar os leads." itens={canais} rotuloTotal="abordagens" />
        <Pizza
          titulo="Resultado das prospecções"
          subtitulo={`Onde parou cada uma das ${num(t.prosp)} prospecções feitas.`}
          rotuloTotal="prospecções"
          itens={[
            { rotulo: "Compareceram à reunião", valor: t.real, cor: C.verde },
            { rotulo: "No-show", valor: t.ns, cor: C.vermelho },
            { rotulo: "Agendaram, reunião ainda não aconteceu", valor: Math.max(0, t.ag - t.real - t.ns), cor: C.marca },
            { rotulo: "Responderam, sem agendar", valor: Math.max(0, t.cont - t.ag), cor: C.azul },
            { rotulo: "Não responderam", valor: Math.max(0, t.prosp - Math.max(t.cont, t.ag)), cor: C.cinza },
          ]}
        />
      </div>
      <div className="mb-6">
        <ColunasPorDia
          titulo="Prospecções e reuniões feitas por dia"
          series={[{ nome: "Prospecções", cor: "bg-marca-600" }, { nome: "Reuniões feitas", cor: "bg-emerald-500" }]}
          dias={diasPeriodo.map((d) => ({ rotulo: `${d.slice(8)}/${d.slice(5, 7)}`, valores: [porDia.get(d)!.prosp, porDia.get(d)!.feitas] }))}
        />
      </div>
      {error && <div className="mb-4"><Aviso tipo="erro">Não foi possível calcular. Confira se o arquivo 0005 do banco foi rodado no Supabase.</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Prospecções", num(t.prosp), `${num(t.lig)} ligações`],
          ["Taxa de conexão", pct(taxa(t.lat, t.lig)), `${num(t.lat)} ligações atendidas`],
          ["Contatos efetivos", num(t.cont), `${num(t.lq)} leads qualificados`],
          ["Reuniões agendadas", num(t.ag), `${num(t.conf)} confirmadas`],
          ["Conversão", pct(taxa(t.ag, t.cont)), "Agendadas ÷ contatos efetivos"],
          ["Comparecimento", pct(taxa(t.real, t.real + t.ns)), `${num(t.real)} realizadas · ${num(t.ns)} no-show`],
        ].map(([titulo, v, s]) => (
          <div key={titulo} className="cartao p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
            <p className="font-display text-3xl text-slate-900">{v}</p>
            <p className="text-[11px] text-slate-500">{s}</p>
          </div>
        ))}
      </section>

      {/* Visão geral mostra só o total do time; o detalhe por SDR aparece ao escolher um no filtro */}
      {pessoa && <div className="grid gap-6">
        <section className="cartao overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 className="font-display text-xl uppercase tracking-wide">Números do SDR</h2>
            <span className="text-xs text-slate-500">Semáforo pela meta de agendamentos</span>
          </div>
          {linhas.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-slate-500">Nenhum SDR ativo{equipe ? " nesta equipe" : ""}.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>#</th><th>SDR</th><th className="text-right">Prospecções</th><th className="text-right">Ligações</th><th className="text-right">Conexão</th>
                    <th className="text-right">Mensagens</th><th className="text-right">Contatos</th><th className="text-right">Leads qualif.</th>
                    <th className="text-right">Agendadas</th><th className="text-right">Confirmadas</th><th className="text-right">Realizadas</th>
                    <th className="text-right">Perdidas</th><th className="text-right">Conversão</th><th className="text-right">Comparec.</th><th className="text-right">Meta</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => (
                    <tr key={l.colaborador_id}>
                      <td className={i === 0 && l.reunioes_agendadas > 0 ? "font-display text-lg text-marca-600" : "text-slate-500"}>{i + 1}</td>
                      <td><Link href={`/equipe/${l.colaborador_id}`} className="font-semibold text-slate-900 hover:text-marca-600">{l.nome}</Link></td>
                      <td className="text-right">
                        {num(l.prospeccoes)}
                        {l.meta_prospeccoes ? <span className="block text-[11px] text-slate-500">meta {num(l.meta_prospeccoes)}</span> : null}
                      </td>
                      <td className="text-right">{num(l.ligacoes)}</td>
                      <td className="text-right">{pct(l.taxa_conexao)}</td>
                      <td className="text-right">{num(l.mensagens)}</td>
                      <td className="text-right">{num(l.contatos_efetivos)}</td>
                      <td className="text-right">{num(l.leads_qualificados)}</td>
                      <td className="text-right font-semibold">{num(l.reunioes_agendadas)}{l.meta_agendadas ? <span className="block text-[11px] font-normal text-slate-500">meta {num(l.meta_agendadas)}</span> : null}</td>
                      <td className="text-right">{num(l.reunioes_confirmadas)}</td>
                      <td className="text-right">{num(l.reunioes_realizadas)}</td>
                      <td className="text-right">{num(l.reunioes_perdidas)}<span className="block text-[11px] text-slate-500">{num(l.no_show)} no-show</span></td>
                      <td className="text-right">{pct(l.taxa_conversao)}</td>
                      <td className="text-right">{pct(l.taxa_comparecimento)}</td>
                      <td className="text-right"><span className={corSemaforo(l.semaforo)}>{l.atingimento == null ? "Sem meta" : pct(l.atingimento)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-4 py-3 text-xs text-slate-500">
            Conexão = atendidas ÷ ligações. Conversão = agendadas ÷ contatos efetivos. Comparecimento = realizadas ÷ (realizadas + no-show). Perdidas = no-show + canceladas. Remarcações não contam como novo agendamento.
          </p>
        </section>

      </div>}
    </>
  );
}
