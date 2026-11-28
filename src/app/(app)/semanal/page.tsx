import { FUNCOES_COMERCIAIS } from "@/lib/rotulos";
import Link from "next/link";
import { exigirPerfil } from "@/lib/sessao";
import { Aviso } from "@/components/aviso";
import { dataBR, ehDataISO, ehUUID, hojeISO, moeda, num, parseISO, somarDias } from "@/lib/formato";
import { diretorio } from "@/lib/pessoas";
import {
  DIAS_CURTOS, DIAS_SEMANA, dataDoDia, fmtDiaMes, lerModelo, segundaDe, situacao,
  type Decisao, type ModeloRito, type RegistroRito,
} from "@/lib/semanal";
import { CartoesSemana, type Contexto, type DadosDia } from "./cartoes-semana";
import { RegistroDia, type Dia } from "./registro-dia";
import { CopiarRelatorio } from "./copiar";
import { CarrosselDia, type DailyDia, type ResumoSemana } from "./carrossel-dia";
import type { Sugestao } from "@/lib/sugestao-semana";

// A sugestão da semana (IA) pode levar até um minuto
export const maxDuration = 120;
import { FormDecisao, AcoesDecisao } from "./decisoes";

export const metadata = { title: "Gestão Semanal" };

type Equipe = { id: string; nome: string; supervisor_id: string | null };
const ABAS = [
  ["dia", "Rotina do dia"],
  ["semana", "Semana"],
  ["decisoes", "Decisões"],
  ["diretoria", "Diretoria"],
] as const;

export default async function SemanalPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const segunda = segundaDe(ehDataISO(sp.semana) ? sp.semana : hoje);
  const sexta = somarDias(segunda, 4);
  const domingo = somarDias(segunda, 6);
  const gestor = perfil.nivel_acesso === "gestor";
  const aba = (ABAS.map((a) => a[0]) as readonly string[]).includes(sp.aba ?? "") ? sp.aba! : "semana";
  const abaFinal = aba === "diretoria" && !gestor ? "semana" : aba;

  const [{ data: equipesRaw }, { data: modelosRaw, error: erroModelo }, time] = await Promise.all([
    supabase.from("equipes").select("id, nome, supervisor_id").eq("ativo", true).order("nome"),
    supabase.from("ritos_modelo").select("dia_semana, nome, objetivo, guia, campos").order("dia_semana"),
    diretorio(supabase),
  ]);
  const nome = new Map(time.map((t) => [t.id, t.nome]));
  const todas = (equipesRaw ?? []) as Equipe[];
  const visiveis = gestor ? todas : todas.filter((e) => e.supervisor_id === perfil.id || e.id === perfil.equipe_id);
  const equipe =
    visiveis.find((e) => e.id === sp.equipe) ?? visiveis.find((e) => e.supervisor_id === perfil.id) ?? visiveis.find((e) => e.id === perfil.equipe_id) ?? visiveis[0];
  const modelos = ((modelosRaw ?? []) as Parameters<typeof lerModelo>[0][]).map(lerModelo);
  const modeloDe = new Map(modelos.map((m) => [m.dia_semana, m]));
  const nomesRitos = Object.fromEntries(modelos.map((m) => [m.dia_semana, m.nome])) as Record<number, string>;

  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const v = { aba: abaFinal, equipe: equipe?.id, semana: segunda !== segundaDe(hoje) ? segunda : undefined, ...extra };
    Object.entries(v).forEach(([k, val]) => val && p.set(k, val));
    return `/semanal?${p.toString()}`;
  };
  const semanaAtual = segunda === segundaDe(hoje);
  const rotuloSemana = `${semanaAtual ? "Esta semana" : "Semana"} (${fmtDiaMes(segunda)} a ${fmtDiaMes(domingo)})`;

  const cabecalho = (
    <div className="mb-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-marca-600">Grupo Silva</p>
      <h1 className="font-display text-3xl uppercase leading-tight tracking-wide text-slate-900 sm:text-4xl">Gestão Semanal</h1>
      <p className="mt-1 max-w-4xl text-sm text-slate-500">
        A semana do gestor: os ritos de segunda a sexta, cada um com guia, registro e próximo passo, e as decisões tomadas. O gestor de cada equipe registra a semana dela; os gestores acompanham todas.
        {perfil.admin_sistema ? " Como administrador, você ajusta os ritos pelo lápis dentro de cada um." : ""}
      </p>
      {perfil.nivel_acesso !== "colaborador" && (
        <p className="mt-1 text-xs text-slate-500">
          Feedbacks, planos de ação e PDI de cada pessoa continuam em <Link href="/lideranca" className="font-semibold underline hover:text-marca-600">Acompanhamento individual</Link>.
        </p>
      )}
    </div>
  );

  if (erroModelo) {
    return (
      <>
        {cabecalho}
        <Aviso tipo="erro">A Gestão Semanal ainda não está instalada no banco. Rode o arquivo supabase/migrations/0008_gestao_semanal.sql no SQL Editor do Supabase.</Aviso>
      </>
    );
  }
  if (!equipe) {
    return (
      <>
        {cabecalho}
        <div className="cartao p-8 text-center text-sm text-slate-500">
          Nenhuma equipe para acompanhar. {gestor ? <Link href="/equipes" className="font-semibold text-marca-700 underline">Crie uma equipe e escolha o gestor dela</Link> : "Peça ao gestor para incluir você numa equipe."}
        </div>
      </>
    );
  }

  const podeGerir = gestor || (perfil.nivel_acesso === "supervisor" && equipe.supervisor_id === perfil.id);
  const gestorEquipe = equipe.supervisor_id ? nome.get(equipe.supervisor_id) ?? "—" : "sem gestor definido";

  // ---- Dados da semana da equipe ----
  const [{ data: regsRaw }, { data: sextaAntRaw }, { data: obsRaw }, { data: decRaw }, { data: membros }, { data: comMeta }, { data: resumo }, { data: motivos }] = await Promise.all([
    supabase.from("ritos_registro").select("id, dia_semana, respostas, registrado_por, atualizado_em").eq("equipe_id", equipe.id).eq("semana", segunda),
    supabase.from("ritos_registro").select("respostas").eq("equipe_id", equipe.id).eq("semana", somarDias(segunda, -7)).eq("dia_semana", 5).maybeSingle(),
    supabase.from("observacoes_dia").select("data, texto, registrado_por").eq("equipe_id", equipe.id).gte("data", segunda).lte("data", sexta),
    supabase.from("decisoes").select("*").eq("equipe_id", equipe.id).order("data", { ascending: false }).order("criado_em", { ascending: false }).limit(200),
    supabase.from("colaboradores").select("id").eq("ativo", true).eq("equipe_id", equipe.id).in("funcao", FUNCOES_COMERCIAIS),
    supabase.rpc("atingimento_metas", { p_inicio: segunda, p_fim: sexta, p_equipe: equipe.id }),
    supabase.rpc("resumo_operacao", { p_inicio: segunda, p_fim: hoje < sexta ? (hoje < segunda ? segunda : hoje) : sexta, p_equipe: equipe.id, p_colaborador: null }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: somarDias(segunda, -7), p_fim: sexta, p_equipe: equipe.id }),
  ]);
  const registros = new Map(((regsRaw ?? []) as RegistroRito[]).map((r) => [r.dia_semana, r]));
  const respSexta = ((sextaAntRaw as { respostas: Record<string, string> } | null)?.respostas ?? {}) as Record<string, string>;
  const decisoes = (decRaw ?? []) as Decisao[];
  const totalMembros = (membros ?? []).length;
  const pessoasComMeta = new Set(((comMeta ?? []) as { colaborador_id: string }[]).map((m) => m.colaborador_id)).size;
  const r = (resumo ?? {}) as Record<string, number | null>;
  const obsPorData = new Map(((obsRaw ?? []) as { data: string; texto: string; registrado_por: string | null }[]).map((o) => [o.data, o]));

  // O que a sexta passada deixou para o kick-off (campos da sexta com "próxima" no nome)
  const modeloSexta = modeloDe.get(5);
  const camposProxima = (modeloSexta?.campos ?? []).filter((c) => /pr[oó]xima/i.test(c.rotulo));
  const deixouSexta = camposProxima.filter((c) => respSexta[c.id]).map((c) => `${c.rotulo}: ${respSexta[c.id]}`);
  const sugestoesKickoff: Record<string, string> = {};
  const modeloSeg = modeloDe.get(1);
  if (modeloSeg && !registros.get(1)) {
    const foco = camposProxima.find((c) => /foco/i.test(c.rotulo));
    const comb = camposProxima.find((c) => /combinad/i.test(c.rotulo));
    const alvoFoco = modeloSeg.campos.find((c) => /foco/i.test(c.rotulo));
    const alvoComb = modeloSeg.campos.find((c) => /combin/i.test(c.rotulo));
    if (foco && alvoFoco && respSexta[foco.id]) sugestoesKickoff[alvoFoco.id] = respSexta[foco.id];
    if (comb && alvoComb && respSexta[comb.id]) sugestoesKickoff[alvoComb.id] = respSexta[comb.id];
  }
  const respostasDe = (dia: number) => {
    const reg = registros.get(dia);
    const m = modeloDe.get(dia);
    if (!reg || !m) return [];
    const linhas = m.campos.filter((c) => reg.respostas[c.id]).map((c) => `${c.rotulo}: ${reg.respostas[c.id]}`);
    if (reg.respostas.obs) linhas.push(`Observações: ${reg.respostas.obs}`);
    return linhas;
  };
  const abertas = decisoes.filter((d) => d.status === "aberta");

  const contextoDe = (dia: number): Contexto[] => {
    if (dia === 1)
      return [
        deixouSexta.length
          ? { titulo: "O que a sexta deixou para esta semana", itens: deixouSexta, texto: "Já veio preenchido no registro abaixo." }
          : { titulo: "O que a sexta deixou para esta semana", texto: "A sexta passada não foi fechada, então não há plano pronto. Preencha o foco e o combinado aqui; a partir da próxima sexta eles já chegam preenchidos." },
        { titulo: "Metas da semana", texto: `${pessoasComMeta} de ${totalMembros} pessoas da equipe têm meta nesta semana.`, link: { href: "/metas", rotulo: "Definir as metas" } },
      ];
    if (dia === 2) {
      const lista = ((motivos ?? []) as { motivo: string; quantidade: number }[]).slice(0, 3).map((m) => `${m.motivo}: ${num(m.quantidade)} perda(s)`);
      return [{ titulo: "O que mais travou as vendas (últimas 2 semanas)", ...(lista.length ? { itens: lista } : { texto: "Nenhuma venda perdida registrada no período." }), link: { href: "/vendas?periodo=mes", rotulo: "Ver vendas" } }];
    }
    if (dia === 3)
      return [{
        titulo: "Números da semana até aqui",
        itens: [
          `Prospecções: ${num(r.prospeccoes)} · Contatos efetivos: ${num(r.contatos_efetivos)}`,
          `Reuniões agendadas: ${num(r.reunioes_agendadas)} · Realizadas: ${num(r.reunioes_realizadas)} · No-show: ${num(r.no_show)}`,
          `Vendas: ${num(r.vendas)} · Faturamento: ${moeda(r.faturamento)}`,
        ],
        link: { href: `/performance?periodo=semana&data=${segunda}&equipe=${equipe.id}`, rotulo: "Ver metas da equipe" },
      }];
    if (dia === 4)
      return [{
        titulo: "Decisões em aberto da equipe",
        ...(abertas.length ? { itens: abertas.slice(0, 5).map((d) => `${d.texto}${d.responsavel ? ` · ${d.responsavel}` : ""}${d.prazo ? ` · até ${dataBR(d.prazo)}` : ""}`) } : { texto: "Nenhuma decisão em aberto." }),
        link: { href: qs({ aba: "decisoes" }), rotulo: "Ver todas as decisões" },
      }];
    const combinado = respostasDe(1);
    return [
      combinado.length
        ? { titulo: "O que foi combinado na segunda", itens: combinado }
        : { titulo: "O que foi combinado na segunda", texto: "O kick-off desta semana não foi registrado." },
      {
        titulo: "Resultado da semana",
        itens: [`Reuniões agendadas: ${num(r.reunioes_agendadas)} · Realizadas: ${num(r.reunioes_realizadas)}`, `Vendas: ${num(r.vendas)} · Faturamento: ${moeda(r.faturamento)}`],
      },
    ];
  };

  const dias: DadosDia[] = [1, 2, 3, 4, 5]
    .filter((d) => modeloDe.has(d))
    .map((d) => {
      const data = dataDoDia(segunda, d);
      const reg = registros.get(d) ?? null;
      return {
        dia: d,
        data,
        dataCurta: `${DIAS_CURTOS[d]}., ${fmtDiaMes(data)}`,
        modelo: modeloDe.get(d)!,
        registro: reg,
        situacao: situacao(Boolean(reg), data, hoje),
        contexto: contextoDe(d),
        sugestoes: d === 1 ? sugestoesKickoff : {},
        detalheCard: d === 1 ? `${pessoasComMeta} de ${totalMembros} com meta na semana.` : undefined,
        autor: reg?.registrado_por ? nome.get(reg.registrado_por) ?? null : null,
      };
    });
  const feitos = dias.filter((d) => d.registro).length;
  const diasObs: Dia[] = [1, 2, 3, 4, 5].map((d) => {
    const data = dataDoDia(segunda, d);
    const o = obsPorData.get(data);
    return { data, rotulo: `${DIAS_CURTOS[d]} ${fmtDiaMes(data)}`, observacao: o?.texto ?? null, autor: o?.registrado_por ? nome.get(o.registrado_por) ?? null : null };
  });

  // ---- Daily de cada dia (lista de presença) e resumo da sexta ----
  let dailyPorDia: Record<number, DailyDia> = {};
  let resumoSemana: ResumoSemana | null = null;
  if (abaFinal === "dia") {
    const [{ data: rituais }, { data: membrosLista }] = await Promise.all([
      supabase.from("rituais").select("id, dia_semana, titulo, hora").eq("ativo", true).lte("dia_semana", 5).order("hora"),
      supabase.from("colaboradores").select("id, nome_completo, funcao").eq("ativo", true).eq("equipe_id", equipe.id).neq("funcao", "gestor").order("nome_completo"),
    ]);
    const primeiroDoDia = new Map<number, { id: string; titulo: string; hora: string }>();
    (rituais ?? []).forEach((r) => { if (!primeiroDoDia.has(r.dia_semana)) primeiroDoDia.set(r.dia_semana, r); });
    const ids = [...primeiroDoDia.values()].map((r) => r.id);
    const { data: presDaily } = ids.length
      ? await supabase.from("ritual_presencas").select("ritual_id, data, colaborador_id, status").in("ritual_id", ids).gte("data", segunda).lte("data", sexta)
      : { data: [] as { ritual_id: string; data: string; colaborador_id: string; status: string }[] };
    const marcado = new Map((presDaily ?? []).map((p) => [`${p.ritual_id}|${p.data}|${p.colaborador_id}`, p.status]));
    dailyPorDia = Object.fromEntries(
      [1, 2, 3, 4, 5].flatMap((d) => {
        const r = primeiroDoDia.get(d);
        if (!r) return [];
        const data = dataDoDia(segunda, d);
        return [[d, {
          ritualId: r.id,
          nome: `${r.titulo} das ${String(r.hora).slice(0, 5)}`,
          data,
          pessoas: ((membrosLista ?? []) as { id: string; nome_completo: string; funcao: string }[]).map((m) => ({
            id: m.id, nome: m.nome_completo, status: (marcado.get(`${r.id}|${data}|${m.id}`) as DailyDia["pessoas"][number]["status"]) ?? null,
          })),
        }]];
      }),
    );
    // Sugestão da semana (IA), se já foi gerada
    const { data: sugRaw } = await supabase.from("sugestoes_semana").select("conteudo, gerado_em, gerado_por").eq("equipe_id", equipe.id).eq("semana", segunda).maybeSingle();
    const sug = sugRaw as { conteudo: Sugestao; gerado_em: string; gerado_por: string | null } | null;
    resumoSemana = {
      sugestao: sug ? { conteudo: sug.conteudo, geradoEm: sug.gerado_em, autor: sug.gerado_por ? nome.get(sug.gerado_por) ?? null : null } : null,
      sugestaoLiberada: hoje >= sexta,
      metas: ((comMeta ?? []) as { colaborador_id: string; nome: string; metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string }[])
        .map((m) => ({ nome: m.nome, metrica: m.metrica, realizado: Number(m.realizado), meta: Number(m.meta), atingimento: Number(m.atingimento), semaforo: m.semaforo }))
        .sort((a, b) => a.nome.localeCompare(b.nome)),
      numeros: [
        ["Prospecções", num(r.prospeccoes)],
        ["Reuniões agendadas", num(r.reunioes_agendadas)],
        ["Reuniões realizadas", num(r.reunioes_realizadas)],
        ["No-show", num(r.no_show)],
        ["Vendas", num(r.vendas)],
        ["Faturamento", moeda(r.faturamento)],
      ],
    };
  }

  // Relatório da semana em texto (para colar no WhatsApp ou e-mail)
  const relatorio = [
    `GESTÃO SEMANAL · ${equipe.nome}`,
    `${rotuloSemana} · Gestor: ${gestorEquipe} · ${feitos} de ${dias.length} ritos feitos`,
    "",
    ...dias.flatMap((d) => [
      `▸ ${DIAS_SEMANA[d.dia]} ${fmtDiaMes(d.data)} · ${d.modelo.nome}: ${d.registro ? "feito" : d.situacao === "atrasado" ? "ATRASADO" : "pendente"}`,
      ...respostasDe(d.dia).map((t) => `   ${t}`),
    ]),
    "",
    "Observações do dia:",
    ...(diasObs.some((o) => o.observacao) ? diasObs.filter((o) => o.observacao).map((o) => `   ${o.rotulo}: ${o.observacao}`) : ["   Nenhuma."]),
    "",
    "Decisões em aberto:",
    ...(abertas.length ? abertas.map((d) => `   • ${d.texto}${d.responsavel ? ` (${d.responsavel}` : ""}${d.prazo ? `${d.responsavel ? ", " : " ("}até ${dataBR(d.prazo)})` : d.responsavel ? ")" : ""}`) : ["   Nenhuma."]),
    "",
    `Números: ${num(r.prospeccoes)} prospecções · ${num(r.reunioes_agendadas)} reuniões agendadas · ${num(r.reunioes_realizadas)} realizadas · ${num(r.vendas)} vendas · ${moeda(r.faturamento)}`,
  ].join("\n");

  // ---- Diretoria: todas as equipes na semana ----
  let diretoria: { e: Equipe; feitos: number; atrasados: number; obs: number; abertas: number }[] = [];
  if (abaFinal === "diretoria") {
    const [{ data: todosRegs }, { data: todasObs }, { data: todasDec }] = await Promise.all([
      supabase.from("ritos_registro").select("equipe_id, dia_semana").eq("semana", segunda),
      supabase.from("observacoes_dia").select("equipe_id").gte("data", segunda).lte("data", sexta),
      supabase.from("decisoes").select("equipe_id").eq("status", "aberta"),
    ]);
    diretoria = visiveis.map((e) => {
      const feitosE = new Set((todosRegs ?? []).filter((x) => x.equipe_id === e.id).map((x) => x.dia_semana));
      const atrasados = [1, 2, 3, 4, 5].filter((d) => !feitosE.has(d) && dataDoDia(segunda, d) < hoje).length;
      return {
        e,
        feitos: feitosE.size,
        atrasados,
        obs: (todasObs ?? []).filter((x) => x.equipe_id === e.id).length,
        abertas: (todasDec ?? []).filter((x) => x.equipe_id === e.id).length,
      };
    });
  }

  const diaHoje = ((parseISO(hoje).getDay() + 6) % 7) + 1;
  const filtroDec = sp.status === "todas" ? "todas" : "abertas";
  const listaDec = filtroDec === "todas" ? decisoes : abertas;

  return (
    <>
      {cabecalho}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap gap-1 rounded-xl bg-slate-50 p-1" aria-label="Abas da gestão semanal">
          {ABAS.filter(([k]) => k !== "diretoria" || gestor).map(([k, rot]) => (
            <Link key={k} href={qs({ aba: k })} aria-current={abaFinal === k ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${abaFinal === k ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:text-slate-900"}`}>
              {rot}
            </Link>
          ))}
        </nav>
        {abaFinal !== "diretoria" && visiveis.length > 1 && (
          <form method="get" className="flex items-center gap-2">
            <input type="hidden" name="aba" value={abaFinal} />
            {!semanaAtual && <input type="hidden" name="semana" value={segunda} />}
            <label htmlFor="equipe" className="sr-only">Equipe</label>
            <select id="equipe" name="equipe" defaultValue={equipe.id} className="campo w-auto min-w-[200px]">
              {visiveis.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
            <button className="botao-secundario px-3">Ver</button>
          </form>
        )}
        <div className="flex items-center gap-1">
          <Link href={qs({ semana: somarDias(segunda, -7) })} className="botao-secundario px-3" aria-label="Semana anterior">‹</Link>
          <span className="px-2 text-sm font-semibold text-slate-900">{rotuloSemana}</span>
          <Link href={qs({ semana: somarDias(segunda, 7) === segundaDe(hoje) ? undefined : somarDias(segunda, 7) })} className="botao-secundario px-3" aria-label="Próxima semana">›</Link>
        </div>
      </div>

      {abaFinal === "diretoria" ? (
        <section className="cartao overflow-hidden">
          <h2 className="px-4 py-3 text-lg font-bold">Todas as equipes · {rotuloSemana}</h2>
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Equipe</th><th>Gestor</th><th className="text-right">Ritos feitos</th><th className="text-right">Atrasados</th><th className="text-right">Observações</th><th className="text-right">Decisões abertas</th><th /></tr></thead>
              <tbody>
                {diretoria.map(({ e, feitos: f, atrasados, obs, abertas: ab }) => (
                  <tr key={e.id}>
                    <td className="font-semibold text-slate-900">{e.nome}</td>
                    <td>{e.supervisor_id ? nome.get(e.supervisor_id) ?? "—" : <span className="text-slate-500">sem gestor</span>}</td>
                    <td className="text-right"><span className={f === 5 ? "selo-verde" : "selo-cinza"}>{f} de 5</span></td>
                    <td className="text-right">{atrasados ? <span className="selo-vermelho">{atrasados}</span> : "0"}</td>
                    <td className="text-right">{obs}</td>
                    <td className="text-right">{ab}</td>
                    <td className="text-right"><Link href={qs({ aba: "semana", equipe: e.id })} className="text-xs font-bold text-marca-700 hover:underline">Ver semana ›</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{equipe.nome}</h2>
              <p className="text-sm text-slate-500">Gestor: {gestorEquipe}. {feitos} de {dias.length} ritos feitos nesta semana.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/equipe?equipe=${equipe.id}`} className="botao-secundario">Pessoas da equipe</Link>
              <CopiarRelatorio texto={relatorio} />
            </div>
          </div>

          {abaFinal === "semana" && (
            <>
              <CartoesSemana dias={dias} equipeId={equipe.id} equipeNome={equipe.nome} semana={segunda} podeGerir={podeGerir} admin={perfil.admin_sistema} />
              <section className="cartao mt-4 p-4">
                <h2 className="text-lg font-bold">Registro do dia</h2>
                <p className="mb-3 text-xs text-slate-500">Todo dia: os números saem sozinhos dos lançamentos, e o gestor escreve a impressão dele na observação do dia.</p>
                <RegistroDia dias={diasObs} equipeId={equipe.id} podeGerir={podeGerir} />
              </section>
            </>
          )}

          {abaFinal === "dia" && (
            <div className="flex flex-col gap-4">
              <CarrosselDia
                dias={dias}
                observacoes={diasObs}
                inicial={semanaAtual && diaHoje <= 5 ? Math.max(0, dias.findIndex((d) => d.dia === diaHoje)) : 0}
                equipeId={equipe.id}
                equipeNome={equipe.nome}
                semana={segunda}
                podeGerir={podeGerir}
                admin={perfil.admin_sistema}
                daily={dailyPorDia}
                resumo={resumoSemana}
              />
              <section className="cartao p-4">
                <h2 className="mb-2 text-lg font-bold">Checklist do dia</h2>
                <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <li><Link href="/presenca" className="font-semibold underline hover:text-marca-600">Marcar a presença do dia</Link> <span className="block text-slate-500">presença, atrasos e faltas</span></li>
                  <li><Link href="/rotina" className="font-semibold underline hover:text-marca-600">Encontro da rotina</Link> <span className="block text-slate-500">lista de presença da daily ou do treinamento</span></li>
                  <li><Link href="/vendas/registrar" className="font-semibold underline hover:text-marca-600">Registrar vendas</Link> <span className="block text-slate-500">lançar as vendas fechadas do dia</span></li>
                  <li><Link href="/alertas" className="font-semibold underline hover:text-marca-600">Alertas</Link> <span className="block text-slate-500">o que precisa de ação hoje</span></li>
                </ul>
              </section>
            </div>
          )}

          {abaFinal === "decisoes" && (
            <div className="flex flex-col gap-4">
              {podeGerir && (
                <section className="cartao p-4">
                  <h2 className="mb-3 text-lg font-bold">Nova decisão</h2>
                  <FormDecisao equipeId={equipe.id} rito={sp.rito && /^[1-5]$/.test(sp.rito) ? Number(sp.rito) : null} nomesRitos={nomesRitos} />
                </section>
              )}
              <section className="cartao overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <h2 className="text-lg font-bold">Decisões da equipe</h2>
                  <div className="flex gap-1 text-sm">
                    <Link href={qs({ aba: "decisoes", status: undefined })} className={filtroDec === "abertas" ? "botao-primario px-3 py-1" : "botao-secundario px-3 py-1"}>Em aberto ({abertas.length})</Link>
                    <Link href={qs({ aba: "decisoes", status: "todas" })} className={filtroDec === "todas" ? "botao-primario px-3 py-1" : "botao-secundario px-3 py-1"}>Todas ({decisoes.length})</Link>
                  </div>
                </div>
                {listaDec.length === 0 ? (
                  <p className="px-4 pb-4 text-sm text-slate-500">Nenhuma decisão {filtroDec === "abertas" ? "em aberto" : "registrada"}.</p>
                ) : (
                  <ul className="divide-y divide-slate-200">
                    {listaDec.map((d) => {
                      const vencida = d.status === "aberta" && d.prazo && d.prazo < hoje;
                      return (
                        <li key={d.id} className={`grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center ${vencida ? "border-l-4 border-l-red-500" : ""}`}>
                          <div className="min-w-0">
                            <p className={`font-semibold ${d.status !== "aberta" ? "text-slate-500 line-through" : "text-slate-900"}`}>{d.texto}</p>
                            <p className="text-xs text-slate-500">
                              {dataBR(d.data)}{d.dia_semana ? ` · ${nomesRitos[d.dia_semana] ?? DIAS_SEMANA[d.dia_semana]}` : ""}
                              {d.responsavel ? ` · ${d.responsavel}` : ""}
                              {d.prazo ? <span className={vencida ? "font-bold text-red-700" : ""}> · {vencida ? "venceu em" : "até"} {dataBR(d.prazo)}</span> : null}
                              {d.status === "cumprida" ? " · cumprida" : d.status === "cancelada" ? " · cancelada" : ""}
                            </p>
                          </div>
                          {podeGerir && <AcoesDecisao d={d} />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
