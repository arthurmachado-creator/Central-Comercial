import { MetaSemanal } from "@/components/meta-semanal";
import { lerMetaSemanal } from "@/lib/meta-semanal";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { FormColaborador } from "../form-colaborador";
import { listarOperacoes } from "@/lib/pessoas";
import { lerMetaIndividualMensal } from "@/app/(app)/metas/painel-actions";
import { AcoesColaborador } from "./acoes";
import { dataBR, hojeISO, intervalo, moeda, num, pct } from "@/lib/formato";
import { ROTULO_FUNCAO, ROTULO_NIVEL_CURTO, ROTULO_PRESENCA, ROTULO_REGISTRO, type Funcao, type Nivel } from "@/lib/rotulos";

export const metadata = { title: "Colaborador" };

type Colab = {
  id: string; nome_completo: string; email: string | null; telefone: string | null; cargo: string | null; funcao: Funcao;
  nivel_acesso: Nivel; data_admissao: string | null; equipe_id: string | null; supervisor_id: string | null; ativo: boolean;
  user_id: string | null; criado_em: string;
  equipe: { nome: string } | null; supervisor: { nome_completo: string } | null;
};

export default async function ColaboradorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil } = await exigirPerfil();

  const { data } = await supabase
    .from("colaboradores")
    .select("*, equipe:equipe_id(nome), supervisor:supervisor_id(nome_completo)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound(); // não existe ou o usuário não tem permissão de ver
  const c = data as unknown as Colab;
  const gestor = perfil.nivel_acesso === "gestor";
  const mes = intervalo("mes", hojeISO());

  const [desemp, presencas, treinos, registros, auditoria, equipes, supervisores] = await Promise.all([
    supabase.rpc("desempenho_colaboradores", { p_inicio: mes.inicio, p_fim: mes.fim, p_equipe: null, p_colaborador: id }),
    supabase.from("presencas").select("data, status, hora_entrada, hora_saida, justificativa").eq("colaborador_id", id).order("data", { ascending: false }).limit(30),
    supabase.from("treinamento_participantes").select("presenca, nota, aproveitamento, treinamento:treinamento_id(nome, inicio, status)").eq("colaborador_id", id).limit(20),
    supabase.from("registros_lider").select("id, tipo, titulo, status, prazo, criado_em").eq("colaborador_id", id).order("criado_em", { ascending: false }).limit(20),
    gestor
      ? supabase.from("auditoria").select("acao, em, dados_antigos, dados_novos").eq("tabela", "colaboradores").eq("registro_id", id).order("em", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as { acao: string; em: string; dados_antigos: Record<string, unknown> | null; dados_novos: Record<string, unknown> | null }[] }),
    gestor ? supabase.from("equipes").select("id, nome").order("nome") : Promise.resolve({ data: [] }),
    gestor ? supabase.from("colaboradores").select("id, nome_completo").eq("ativo", true).in("nivel_acesso", ["gestor", "supervisor"]).order("nome_completo") : Promise.resolve({ data: [] }),
  ]);

  const d = (desemp.data ?? [])[0] as Record<string, number | string | null> | undefined;
  const pres = (presencas.data ?? []) as { data: string; status: string; hora_entrada: string | null; hora_saida: string | null; justificativa: string | null }[];
  const presMes = pres.filter((p) => p.data >= mes.inicio);
  const contados = presMes.filter((p) => ["presente", "atrasado", "ausente"].includes(p.status));
  const assiduidade = contados.length ? Math.round((contados.filter((p) => p.status !== "ausente").length / contados.length) * 1000) / 10 : null;
  const treinosLista = (treinos.data ?? []) as unknown as { presenca: string; nota: number | null; aproveitamento: string | null; treinamento: { nome: string; inicio: string; status: string } | null }[];

  return (
    <>
      <Cabecalho
        titulo={c.nome_completo}
        descricao={`${ROTULO_FUNCAO[c.funcao]}${c.cargo ? " · " + c.cargo : ""}${c.equipe ? " · " + c.equipe.nome : ""}`}
        acoes={ehLider(perfil) && <Link href="/equipe" className="botao-secundario">Voltar à lista</Link>}
      />
      {sp.criado && <div className="mb-4"><Aviso tipo="sucesso">Colaborador cadastrado. {c.email ? "Peça para a pessoa entrar em “Primeiro acesso” com este e-mail para criar a senha." : ""}</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="cartao p-4"><p className="rotulo">Assiduidade no mês</p><p className="text-2xl font-bold">{pct(assiduidade)}</p><p className="text-xs text-slate-500">{presMes.filter((p) => p.status === "ausente").length} faltas · {presMes.filter((p) => p.status === "atrasado").length} atrasos</p></div>
        <div className="cartao p-4"><p className="rotulo">Prospecções no mês</p><p className="text-2xl font-bold">{num(d?.prospeccoes)}</p><p className="text-xs text-slate-500">{num(d?.reunioes_agendadas)} reuniões agendadas</p></div>
        <div className="cartao p-4"><p className="rotulo">Vendas no mês</p><p className="text-2xl font-bold">{num(d?.vendas)}</p><p className="text-xs text-slate-500">{moeda(d?.faturamento)}</p></div>
        <div className="cartao p-4"><p className="rotulo">Atingimento</p><p className="text-2xl font-bold">{d?.atingimento == null ? "—" : pct(d.atingimento)}</p><p className="text-xs text-slate-500">{d?.metrica_principal ? "Métrica principal da função" : "Função sem meta principal"}</p></div>
      </section>

      {(c.funcao === "closer" || c.funcao === "vendedor") && (
        <div className="mb-6">
          <MetaSemanal
            colaboradorId={c.id}
            nome={c.nome_completo.split(" ")[0]}
            dados={await lerMetaSemanal(supabase, c.id)}
            editavel={ehLider(perfil) && c.id !== perfil.id}
            compacta
          />
          <p className="mt-1 text-xs text-slate-500">
            A meta semanal recomeça toda segunda. Também aparece em <Link href={`/vendas?pessoa=${c.id}`} className="font-semibold underline hover:text-marca-600">Vendas</Link>, ao filtrar por esta pessoa.
          </p>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {gestor ? (
            <section id="editar" className="cartao scroll-mt-6 p-6">
              <h2 className="mb-4 font-bold">Editar usuário</h2>
              <FormColaborador
                valores={{ ...c, meta_vendas: c.funcao === "closer" || c.funcao === "vendedor" ? await lerMetaIndividualMensal(c.id, "faturamento") : null }}
                equipes={(equipes.data ?? []) as { id: string; nome: string }[]}
                supervisores={(supervisores.data ?? []) as { id: string; nome_completo: string }[]}
                podeDefinirAdmin={perfil.admin_sistema}
                operacoes={await listarOperacoes(supabase)}
              />
              <hr className="my-6 border-slate-200" />
              <AcoesColaborador id={c.id} ativo={c.ativo} proprio={c.id === perfil.id} temLogin={Boolean(c.user_id && c.email)} />
            </section>
          ) : (
            <section className="cartao p-6">
              <h2 className="mb-4 font-bold">Cadastro</h2>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                {[
                  ["E-mail", c.email ?? "—"], ["Telefone", c.telefone ?? "—"], ["Função", ROTULO_FUNCAO[c.funcao]], ["Cargo", c.cargo ?? "—"],
                  ["Equipe", c.equipe?.nome ?? "—"], ["Supervisor", c.supervisor?.nome_completo ?? "—"], ["Admissão", dataBR(c.data_admissao)],
                  ["Acesso", ROTULO_NIVEL_CURTO[c.nivel_acesso]], ["Status", c.ativo ? "Ativo" : "Inativo"],
                ].map(([k, v]) => (
                  <div key={k}><dt className="rotulo">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          )}

          <section className="cartao overflow-hidden">
            <h2 className="px-5 pt-5 font-bold">Presença recente</h2>
            {pres.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Nenhuma presença registrada ainda.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabela">
                  <thead><tr><th>Data</th><th>Status</th><th>Entrada</th><th>Saída</th><th>Justificativa</th></tr></thead>
                  <tbody>
                    {pres.map((p) => (
                      <tr key={p.data}>
                        <td>{dataBR(p.data)}</td>
                        <td><span className={p.status === "presente" ? "selo-verde" : p.status === "atrasado" ? "selo-amarelo" : p.status === "ausente" ? "selo-vermelho" : "selo-cinza"}>{ROTULO_PRESENCA[p.status]}</span></td>
                        <td>{p.hora_entrada?.slice(0, 5) ?? "—"}</td>
                        <td>{p.hora_saida?.slice(0, 5) ?? "—"}</td>
                        <td className="max-w-xs truncate">{p.justificativa ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="cartao p-5">
            <h2 className="mb-3 font-bold">Treinamentos</h2>
            {treinosLista.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum treinamento ainda.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {treinosLista.map((t, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{t.treinamento?.nome} <span className="text-slate-400">· {dataBR(t.treinamento?.inicio)}</span></span>
                    <span className={t.presenca === "presente" ? "selo-verde" : t.presenca === "ausente" ? "selo-vermelho" : "selo-cinza"}>{t.presenca === "presente" ? "Participou" : t.presenca === "ausente" ? "Faltou" : t.presenca === "justificado" ? "Justificou" : "Pendente"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="cartao p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold">Acompanhamento do líder</h2>
              {ehLider(perfil) && c.id !== perfil.id && <Link href={`/lideranca/novo?pessoa=${c.id}`} className="text-xs font-bold text-marca-700 hover:underline">Novo registro ›</Link>}
            </div>
            {(registros.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum feedback, plano de ação ou PDI registrado.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(registros.data ?? []).map((r) => (
                  <li key={r.id}>
                    <Link href={`/lideranca/${r.id}`} className="flex items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-slate-50">
                      <span className="min-w-0 truncate"><span className="font-semibold">{ROTULO_REGISTRO[r.tipo]}</span> · {r.titulo}</span>
                      <span className={r.status === "concluido" ? "selo-verde" : "selo-cinza"}>{r.status === "concluido" ? "Concluído" : r.prazo ? `até ${dataBR(r.prazo)}` : dataBR(r.criado_em)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {gestor && (
            <section className="cartao p-5">
              <h2 className="mb-3 font-bold">Histórico de alterações do cadastro</h2>
              {(auditoria.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">Sem alterações registradas.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {(auditoria.data ?? []).map((a, i) => {
                    const mudou = a.acao === "UPDATE" && a.dados_antigos && a.dados_novos
                      ? Object.keys(a.dados_novos).filter((k) => !["atualizado_em"].includes(k) && JSON.stringify(a.dados_novos![k]) !== JSON.stringify(a.dados_antigos![k]))
                      : [];
                    return (
                      <li key={i}>
                        <span className="font-semibold">{a.acao === "INSERT" ? "Cadastrado" : a.acao === "UPDATE" ? "Alterado" : "Excluído"}</span>{" "}
                        <span className="text-slate-500">em {new Date(a.em).toLocaleString("pt-BR")}</span>
                        {mudou.length > 0 && <span className="block text-xs text-slate-500">Campos: {mudou.join(", ")}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
