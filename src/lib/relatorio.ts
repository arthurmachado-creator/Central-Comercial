import type { SupabaseClient } from "@supabase/supabase-js";
import { ehDataISO, ehUUID, hojeISO, intervalo, type Periodo } from "@/lib/formato";
import type { Funcao } from "@/lib/rotulos";

export type FiltroRelatorio = { periodo: Periodo; data: string; equipe: string | null };

export function lerFiltro(sp: Record<string, string | undefined> | URLSearchParams): FiltroRelatorio {
  const get = (k: string) => (sp instanceof URLSearchParams ? sp.get(k) ?? undefined : sp[k]);
  const p = get("periodo");
  const periodo: Periodo = p === "dia" || p === "mes" ? p : "semana";
  const d = get("data");
  const e = get("equipe");
  return { periodo, data: ehDataISO(d) ? d : hojeISO(), equipe: ehUUID(e) ? e : null };
}

export type Pessoa = {
  colaborador_id: string; nome: string; funcao: Funcao; dias_presente: number; dias_ausente: number; dias_atrasado: number; dias_justificada: number; dias_folga: number;
  prospeccoes: number; ligacoes: number; contatos_efetivos: number; reunioes_agendadas: number; reunioes_realizadas: number; vendas: number; faturamento: number;
  atingimento: number | null; semaforo: string;
};
export type Sdr = {
  colaborador_id: string; nome: string; prospeccoes: number; ligacoes: number; ligacoes_atendidas: number; mensagens: number; contatos_efetivos: number;
  leads_qualificados: number; reunioes_agendadas: number; reunioes_confirmadas: number; reunioes_realizadas: number; no_show: number; reunioes_perdidas: number;
  taxa_conexao: number | null; taxa_conversao: number | null; taxa_comparecimento: number | null; atingimento: number | null; semaforo: string;
};
export type Vendedor = {
  colaborador_id: string; nome: string; funcao: Funcao; reunioes_recebidas: number; reunioes_realizadas: number; propostas: number; negociacoes_abertas: number;
  vendas: number; vendas_perdidas: number; faturamento: number; ticket_medio: number | null; taxa_conversao: number | null; meta_faturamento: number | null;
  atingimento: number | null; semaforo: string;
};
export type MetaLinha = { colaborador_id: string; nome: string; metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string };
export type Alerta = { severidade: string; tipo: string; colaborador_id: string | null; mensagem: string };

export type Relatorio = {
  filtro: FiltroRelatorio;
  inicio: string;
  fim: string;
  rotulo: string;
  equipeNome: string | null;
  geradoEm: string;
  resumo: Record<string, number | null>;
  pessoas: Pessoa[];
  sdrs: Sdr[];
  vendedores: Vendedor[];
  metas: MetaLinha[];
  motivos: { motivo: string; quantidade: number }[];
  alertas: Alerta[];
  lideranca: Record<string, number>;
};

/** Converte números que o banco devolve como texto (numeric) */
function numeros<T extends Record<string, unknown>>(linhas: T[]): T[] {
  return linhas.map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v])) as T);
}

/** Junta tudo o que o relatório gerencial precisa. Usa as mesmas funções do banco dos painéis (e as mesmas permissões). */
export async function montarRelatorio(supabase: SupabaseClient, filtro: FiltroRelatorio): Promise<Relatorio> {
  const { inicio, fim, rotulo } = intervalo(filtro.periodo, filtro.data);
  const hoje = hojeISO();
  const fimMetas = fim > hoje && inicio <= hoje ? hoje : fim;
  const dataAlertas = fim < hoje ? fim : hoje;
  const eq = filtro.equipe;

  const [resumo, pessoas, sdrs, vendedores, metas, motivos, alertas, lideranca, equipe] = await Promise.all([
    supabase.rpc("resumo_operacao", { p_inicio: inicio, p_fim: fim, p_equipe: eq, p_colaborador: null }),
    supabase.rpc("desempenho_colaboradores", { p_inicio: inicio, p_fim: fim, p_equipe: eq, p_colaborador: null }),
    supabase.rpc("desempenho_sdr", { p_inicio: inicio, p_fim: fim, p_equipe: eq }),
    supabase.rpc("desempenho_vendas", { p_inicio: inicio, p_fim: fim, p_equipe: eq }),
    supabase.rpc("atingimento_metas", { p_inicio: inicio, p_fim: fimMetas, p_equipe: eq }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: inicio, p_fim: fim, p_equipe: eq }),
    supabase.rpc("alertas", { p_data: dataAlertas }),
    supabase.rpc("resumo_lideranca", { p_data: hoje }),
    eq ? supabase.from("equipes").select("nome").eq("id", eq).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const listaPessoas = numeros((pessoas.data ?? []) as Pessoa[]).sort((a, b) => a.nome.localeCompare(b.nome));
  const idsEquipe = new Set(listaPessoas.map((p) => p.colaborador_id));
  const listaAlertas = ((alertas.data ?? []) as Alerta[])
    .filter((a) => !eq || !a.colaborador_id || idsEquipe.has(a.colaborador_id))
    .sort((a, b) => (a.severidade === b.severidade ? 0 : a.severidade === "critico" ? -1 : 1));

  return {
    filtro,
    inicio,
    fim,
    rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1),
    equipeNome: (equipe.data as { nome: string } | null)?.nome ?? null,
    geradoEm: new Date().toISOString(),
    resumo: (resumo.data ?? {}) as Record<string, number | null>,
    pessoas: listaPessoas,
    sdrs: numeros((sdrs.data ?? []) as Sdr[]).sort((a, b) => b.reunioes_agendadas - a.reunioes_agendadas || b.prospeccoes - a.prospeccoes),
    vendedores: numeros((vendedores.data ?? []) as Vendedor[]).sort((a, b) => b.faturamento - a.faturamento),
    metas: numeros((metas.data ?? []) as MetaLinha[]).sort((a, b) => a.nome.localeCompare(b.nome) || a.metrica.localeCompare(b.metrica)),
    motivos: numeros((motivos.data ?? []) as { motivo: string; quantidade: number }[]),
    alertas: listaAlertas,
    lideranca: (lideranca.data ?? {}) as Record<string, number>,
  };
}

export const ROT_PERIODO: Record<Periodo, string> = { dia: "Relatório diário", semana: "Relatório semanal", mes: "Relatório mensal" };

export const assiduidade = (p: Pessoa) => {
  const base = p.dias_presente + p.dias_atrasado + p.dias_ausente;
  return base ? Math.round(((p.dias_presente + p.dias_atrasado) / base) * 1000) / 10 : null;
};

export const queryRelatorio = (f: FiltroRelatorio) =>
  new URLSearchParams({ periodo: f.periodo, data: f.data, ...(f.equipe ? { equipe: f.equipe } : {}) }).toString();
