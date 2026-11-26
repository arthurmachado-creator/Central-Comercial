import Link from "next/link";
import { exigirPerfil } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { ehDataISO, hojeISO, parseISO, somarDias } from "@/lib/formato";

export const metadata = { title: "Alertas" };

type Alerta = { severidade: string; tipo: string; colaborador_id: string | null; referencia_id: string | null; mensagem: string };

/** Grupo, título e onde agir para cada tipo de alerta */
const TIPOS: Record<string, { grupo: string; acao: (a: Alerta, data: string) => { href: string; rotulo: string } | null }> = {
  sem_presenca: { grupo: "Presença", acao: (_, d) => ({ href: `/presenca?data=${d}`, rotulo: "Fazer a chamada" }) },
  ausente: { grupo: "Presença", acao: (a) => (a.colaborador_id ? { href: `/equipe/${a.colaborador_id}`, rotulo: "Ver histórico" } : null) },
  atraso: { grupo: "Presença", acao: (a) => (a.colaborador_id ? { href: `/equipe/${a.colaborador_id}`, rotulo: "Ver histórico" } : null) },
  atrasos_recorrentes: { grupo: "Presença", acao: () => ({ href: "/presenca/relatorio", rotulo: "Relatório de presença" }) },
  faltas_rotina: { grupo: "Presença", acao: () => ({ href: "/rotina", rotulo: "Rotina do time" }) },
  treinamento_nao_realizado: { grupo: "Treinamentos", acao: (a) => (a.referencia_id ? { href: `/treinamentos/${a.referencia_id}`, rotulo: "Abrir treinamento" } : null) },
  ausencia_treinamento: { grupo: "Treinamentos", acao: (a) => (a.referencia_id ? { href: `/treinamentos/${a.referencia_id}`, rotulo: "Abrir treinamento" } : null) },
  sdr_prospeccao_baixa: { grupo: "Prospecção e reuniões", acao: () => ({ href: "/sdr?periodo=semana", rotulo: "Painel dos SDRs" }) },
  sem_prospeccao: { grupo: "Prospecção e reuniões", acao: () => ({ href: "/prospeccao", rotulo: "Lançar prospecção" }) },
  queda_produtividade: { grupo: "Prospecção e reuniões", acao: () => ({ href: "/sdr?periodo=semana", rotulo: "Painel dos SDRs" }) },
  poucas_reunioes: { grupo: "Prospecção e reuniões", acao: () => ({ href: "/sdr?periodo=semana", rotulo: "Painel dos SDRs" }) },
  comparecimento_baixo: { grupo: "Prospecção e reuniões", acao: () => ({ href: "/reunioes?status=no_show&periodo=mes", rotulo: "Ver no-shows" }) },
  reuniao_sem_status: { grupo: "Prospecção e reuniões", acao: (a) => (a.referencia_id ? { href: `/reunioes/${a.referencia_id}`, rotulo: "Atualizar reunião" } : null) },
  vendedor_abaixo_meta: { grupo: "Vendas e metas", acao: () => ({ href: "/vendas?periodo=semana", rotulo: "Painel de vendas" }) },
  plano_vencido: { grupo: "Gestão do líder", acao: (a) => (a.referencia_id ? { href: `/lideranca/${a.referencia_id}`, rotulo: "Abrir plano" } : null) },
};
const GRUPOS = ["Presença", "Prospecção e reuniões", "Vendas e metas", "Treinamentos", "Gestão do líder", "Outros"];

export default async function AlertasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const data = ehDataISO(sp.data) ? sp.data : hoje;
  const soCriticos = sp.criticos === "1";
  const { data: raw, error } = await supabase.rpc("alertas", { p_data: data });
  const todos = ((raw ?? []) as Alerta[]).sort((a, b) => (a.severidade === b.severidade ? 0 : a.severidade === "critico" ? -1 : 1));
  const alertas = soCriticos ? todos.filter((a) => a.severidade === "critico") : todos;
  const criticos = todos.filter((a) => a.severidade === "critico").length;
  const porGrupo = new Map<string, Alerta[]>();
  alertas.forEach((a) => {
    const g = TIPOS[a.tipo]?.grupo ?? "Outros";
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), a]);
  });
  const titulo = parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  const link = (d: string, c = soCriticos) => `/alertas?data=${d}${c ? "&criticos=1" : ""}`;

  return (
    <>
      <Cabecalho titulo="Alertas" descricao={`${titulo.charAt(0).toUpperCase() + titulo.slice(1)} · o que precisa de ação, calculado automaticamente`} />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href={link(somarDias(data, -1))} className="botao-secundario">‹ Dia anterior</Link>
        {data !== hoje && <Link href={link(hoje)} className="botao-secundario">Hoje</Link>}
        <Link href={link(somarDias(data, 1))} className="botao-secundario">Próximo dia ›</Link>
        <span className="flex-1" />
        <Link href={link(data, false)} className={!soCriticos ? "botao-primario" : "botao-secundario"}>Todos ({todos.length})</Link>
        <Link href={link(data, true)} className={soCriticos ? "botao-primario" : "botao-secundario"}>Só críticos ({criticos})</Link>
      </div>

      {error && <Aviso tipo="erro">Não foi possível calcular os alertas. Confira se o arquivo 0006 do banco foi rodado no Supabase.</Aviso>}

      {!error && alertas.length === 0 ? (
        <div className="cartao p-10 text-center">
          <p className="font-display text-3xl uppercase text-emerald-700">Tudo em dia</p>
          <p className="mt-1 text-sm text-slate-500">Nenhum alerta {soCriticos ? "crítico " : ""}para este dia.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {GRUPOS.filter((g) => porGrupo.has(g)).map((g) => (
            <section key={g} className="cartao overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="font-display text-xl uppercase tracking-wide">{g}</h2>
                <span className="selo-cinza">{porGrupo.get(g)!.length}</span>
              </div>
              <ul className="divide-y divide-slate-200">
                {porGrupo.get(g)!.map((a, i) => {
                  const acao = TIPOS[a.tipo]?.acao(a, data);
                  return (
                    <li key={i} className={`flex flex-wrap items-start gap-3 px-4 py-3 ${a.severidade === "critico" ? "border-l-4 border-l-red-500" : "border-l-4 border-l-amber-400"}`}>
                      <span className={a.severidade === "critico" ? "selo-vermelho" : "selo-amarelo"}>{a.severidade === "critico" ? "Crítico" : "Atenção"}</span>
                      <span className="min-w-0 flex-1 text-sm text-slate-800">{a.mensagem}</span>
                      {acao && <Link href={acao.href} className="text-xs font-bold text-marca-700 hover:underline">{acao.rotulo} ›</Link>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
