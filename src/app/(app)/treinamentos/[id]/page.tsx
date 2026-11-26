import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataDoTimestamp, ehUUID, hojeISO, horaDoTimestamp, parseISO, pct } from "@/lib/formato";
import { ROTULO_FUNCAO, type Funcao } from "@/lib/rotulos";
import { pessoasGerenciaveis, pessoasVisiveis } from "@/lib/pessoas";
import { FormTreinamento } from "../form-treinamento";
import { LinhaParticipante, type LinhaPart } from "./participante";
import { ExcluirTreinamento } from "./excluir";
import { adicionarParticipantes, concluirTreinamento } from "../actions";

export const metadata = { title: "Treinamento" };

type Treino = {
  id: string; nome: string; tema: string | null; inicio: string; fim: string | null; status: string; observacoes: string | null;
  responsavel_id: string | null; responsavel_nome: string | null; responsavel: { nome_completo: string } | null;
};
type Part = {
  colaborador_id: string; presenca: string; nota: number | null; aproveitamento: string | null; observacoes: string | null; obrigatorio: boolean;
  colaborador: { nome_completo: string; funcao: Funcao; equipe: { nome: string } | null } | null;
};

export default async function TreinamentoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  if (!ehUUID(id)) notFound();
  const sp = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const lider = ehLider(perfil);

  const [{ data: tRaw }, { data: partsRaw }] = await Promise.all([
    supabase.from("treinamentos").select("*, responsavel:responsavel_id(nome_completo)").eq("id", id).maybeSingle(),
    supabase
      .from("treinamento_participantes")
      .select("colaborador_id, presenca, nota, aproveitamento, observacoes, obrigatorio, colaborador:colaborador_id(nome_completo, funcao, equipe:equipe_id(nome))")
      .eq("treinamento_id", id),
  ]);
  if (!tRaw) notFound();
  const t = tRaw as unknown as Treino;
  const parts = ((partsRaw ?? []) as unknown as Part[]).sort((a, b) => (a.colaborador?.nome_completo ?? "").localeCompare(b.colaborador?.nome_completo ?? ""));
  const [gerenciaveis, responsaveis] = lider ? await Promise.all([pessoasGerenciaveis(supabase, perfil), pessoasVisiveis(supabase)]) : [[], []];
  const podeGerir = new Set(gerenciaveis.map((g) => g.id));
  const jaNaLista = new Set(parts.map((p) => p.colaborador_id));
  const disponiveis = gerenciaveis.filter((g) => !jaNaLista.has(g.id));

  const data = dataDoTimestamp(t.inicio);
  const presentes = parts.filter((p) => p.presenca === "presente").length;
  const ausentes = parts.filter((p) => p.presenca === "ausente").length;
  const pendentes = parts.filter((p) => p.presenca === "pendente").length;
  const notas = parts.map((p) => p.nota).filter((n): n is number => n != null).map(Number);
  const media = notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null;
  const participacao = presentes + ausentes ? Math.round((presentes / (presentes + ausentes)) * 1000) / 10 : null;
  const passou = data <= hojeISO();

  const linhas: LinhaPart[] = parts.map((p) => ({
    colaborador_id: p.colaborador_id,
    nome: p.colaborador?.nome_completo ?? "—",
    detalhe: `${p.colaborador ? ROTULO_FUNCAO[p.colaborador.funcao] : ""}${p.colaborador?.equipe ? " · " + p.colaborador.equipe.nome : ""}`,
    presenca: p.presenca,
    nota: p.nota,
    aproveitamento: p.aproveitamento,
    observacoes: p.observacoes,
    obrigatorio: p.obrigatorio,
    podeEditar: lider && podeGerir.has(p.colaborador_id),
  }));

  return (
    <>
      <Cabecalho
        titulo={t.nome}
        descricao={`${parseISO(data).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} · ${horaDoTimestamp(t.inicio)}${t.fim ? "–" + horaDoTimestamp(t.fim) : ""} · ${t.responsavel?.nome_completo ?? t.responsavel_nome ?? "sem responsável"}`}
        acoes={<Link href={`/treinamentos?mes=${data.slice(0, 7)}`} className="botao-secundario">Voltar ao calendário</Link>}
      />
      {sp.criado && <div className="mb-4"><Aviso tipo="sucesso">Treinamento criado. Depois que ele acontecer, marque a presença e a avaliação de cada pessoa aqui.</Aviso></div>}
      {sp.aviso && <div className="mb-4"><Aviso tipo="erro">O treinamento foi criado, mas alguns participantes não puderam ser convocados (fora da sua equipe).</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="cartao p-3"><p className="rotulo">Situação</p><p className="text-lg font-bold capitalize">{t.status}</p></div>
        <div className="cartao p-3"><p className="rotulo">Convocados</p><p className="text-2xl font-bold">{parts.length}</p></div>
        <div className="cartao p-3"><p className="rotulo">Presentes</p><p className="text-2xl font-bold text-emerald-700">{presentes}</p><p className="text-xs text-slate-500">{ausentes} faltas · {pendentes} pendentes</p></div>
        <div className="cartao p-3"><p className="rotulo">Participação</p><p className="text-2xl font-bold">{pct(participacao)}</p></div>
        <div className="cartao p-3"><p className="rotulo">Nota média</p><p className="text-2xl font-bold">{media == null ? "—" : String(media).replace(".", ",")}</p></div>
      </section>

      {lider && t.status === "planejado" && passou && (
        <form action={concluirTreinamento} className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <input type="hidden" name="id" value={t.id} />
          <p className="text-sm font-medium text-amber-900">Este treinamento já passou. Ele aconteceu?</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="todos_presentes" defaultChecked className="h-4 w-4 accent-marca-600" /> Marcar os {pendentes} pendentes como presentes
          </label>
          <button className="botao-primario">Marcar como realizado</button>
        </form>
      )}

      <section className="cartao mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="font-bold">Participantes</h2>
          {lider && <p className="text-xs text-slate-500">Nota de 0 a 10 e aproveitamento só para quem participou.</p>}
        </div>
        {linhas.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500">Ninguém convocado ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Colaborador</th><th>Presença</th><th>Nota</th><th>Aproveitamento</th><th>Observações</th><th>Obrigatório</th><th /></tr></thead>
              <tbody>
                {linhas.map((p) => <LinhaParticipante key={p.colaborador_id} treinamentoId={t.id} p={p} />)}
              </tbody>
            </table>
          </div>
        )}
        {lider && disponiveis.length > 0 && (
          <form action={adicionarParticipantes} className="flex flex-wrap items-end gap-3 border-t border-slate-100 px-4 py-3">
            <input type="hidden" name="treinamento_id" value={t.id} />
            <div className="min-w-[240px] flex-1">
              <label htmlFor="add" className="rotulo">Convocar mais pessoas</label>
              <select id="add" name="participantes" multiple size={Math.min(5, disponiveis.length)} className="campo">
                {disponiveis.map((d) => <option key={d.id} value={d.id}>{d.nome} · {ROTULO_FUNCAO[d.funcao]}</option>)}
              </select>
              <p className="mt-1 text-xs text-slate-500">Segure Ctrl para escolher várias.</p>
            </div>
            <button className="botao-secundario">Adicionar</button>
          </form>
        )}
      </section>

      {lider && (
        <section className="cartao p-6">
          <h2 className="mb-4 font-bold">Dados do treinamento</h2>
          <FormTreinamento
            valores={{
              id: t.id, nome: t.nome, tema: t.tema, data, hora_inicio: horaDoTimestamp(t.inicio), hora_fim: t.fim ? horaDoTimestamp(t.fim) : null,
              responsavel_id: t.responsavel_id, responsavel_nome: t.responsavel_nome, status: t.status, observacoes: t.observacoes,
            }}
            pessoas={[]}
            responsaveis={responsaveis}
            dataInicial={data}
          />
          {perfil.nivel_acesso === "gestor" && (
            <div className="mt-6 border-t border-slate-100 pt-4"><ExcluirTreinamento id={t.id} /></div>
          )}
        </section>
      )}
      {!lider && t.observacoes && (
        <section className="cartao p-6"><h2 className="mb-2 font-bold">Observações</h2><p className="whitespace-pre-line text-sm text-slate-700">{t.observacoes}</p></section>
      )}
    </>
  );
}
