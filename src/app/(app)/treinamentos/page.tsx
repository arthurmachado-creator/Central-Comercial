import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import { dataDoTimestamp, diasDoMes, ehMes, hojeISO, horaDoTimestamp, mesVizinho, nomeMes, parseISO, pct, somarDias, timestampBR } from "@/lib/formato";

export const metadata = { title: "Treinamentos" };

type Treino = {
  id: string; nome: string; tema: string | null; inicio: string; status: string; responsavel_nome: string | null;
  responsavel: { nome_completo: string } | null;
  participantes: { presenca: string; nota: number | null }[];
};
type Part = {
  colaborador_id: string; presenca: string; nota: number | null; aproveitamento: string | null; obrigatorio: boolean;
  colaborador: { nome_completo: string; ativo: boolean } | null;
};

const SELO_STATUS: Record<string, [string, string]> = {
  planejado: ["selo-azul", "Planejado"],
  realizado: ["selo-verde", "Realizado"],
  cancelado: ["selo-cinza", "Cancelado"],
};

export default async function TreinamentosPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const mes = ehMes(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const dias = diasDoMes(mes);
  const lider = ehLider(perfil);
  const inicio90 = timestampBR(somarDias(hoje, -90), "00:00");

  const [{ data: treinosRaw }, { data: partsRaw }] = await Promise.all([
    supabase
      .from("treinamentos")
      .select("id, nome, tema, inicio, status, responsavel_nome, responsavel:responsavel_id(nome_completo), participantes:treinamento_participantes(presenca, nota)")
      .gte("inicio", timestampBR(dias[0], "00:00"))
      .lte("inicio", timestampBR(dias[dias.length - 1], "23:59"))
      .order("inicio"),
    lider
      ? supabase
          .from("treinamento_participantes")
          .select("colaborador_id, presenca, nota, aproveitamento, obrigatorio, colaborador:colaborador_id(nome_completo, ativo), treinamento:treinamento_id!inner(inicio, status)")
          .eq("treinamento.status", "realizado")
          .gte("treinamento.inicio", inicio90)
      : Promise.resolve({ data: [] }),
  ]);
  const treinos = (treinosRaw ?? []) as unknown as Treino[];
  const porDia = new Map<string, Treino[]>();
  treinos.forEach((t) => {
    const d = dataDoTimestamp(t.inicio);
    porDia.set(d, [...(porDia.get(d) ?? []), t]);
  });

  // Quem precisa de desenvolvimento (últimos 90 dias, treinamentos realizados)
  const porPessoa = new Map<string, { nome: string; conv: number; pres: number; aus: number; jus: number; notas: number[]; insuf: number }>();
  ((partsRaw ?? []) as unknown as Part[]).forEach((p) => {
    if (!p.colaborador?.ativo) return;
    const r = porPessoa.get(p.colaborador_id) ?? { nome: p.colaborador.nome_completo, conv: 0, pres: 0, aus: 0, jus: 0, notas: [], insuf: 0 };
    if (p.obrigatorio) r.conv++;
    if (p.presenca === "presente") r.pres++;
    if (p.presenca === "ausente") r.aus++;
    if (p.presenca === "justificado") r.jus++;
    if (p.nota != null) r.notas.push(Number(p.nota));
    if (p.aproveitamento === "insuficiente") r.insuf++;
    porPessoa.set(p.colaborador_id, r);
  });
  const desenvolvimento = [...porPessoa.entries()]
    .map(([id, r]) => {
      const participacao = r.pres + r.aus ? Math.round((r.pres / (r.pres + r.aus)) * 1000) / 10 : null;
      const media = r.notas.length ? Math.round((r.notas.reduce((a, b) => a + b, 0) / r.notas.length) * 10) / 10 : null;
      const motivos: string[] = [];
      if (participacao !== null && participacao < 80) motivos.push(`participação de ${pct(participacao)}`);
      if (r.aus >= 2) motivos.push(`${r.aus} faltas sem justificativa`);
      if (media !== null && media < 6) motivos.push(`nota média ${String(media).replace(".", ",")}`);
      if (r.insuf > 0) motivos.push(`${r.insuf} aproveitamento(s) insuficiente(s)`);
      return { id, ...r, participacao, media, motivos };
    })
    .sort((a, b) => b.motivos.length - a.motivos.length || (a.participacao ?? 100) - (b.participacao ?? 100));
  const precisam = desenvolvimento.filter((d) => d.motivos.length > 0);

  // Grade do calendário (segunda a domingo)
  const offset = (parseISO(dias[0]).getDay() + 6) % 7;
  const celulas: (string | null)[] = [...Array(offset).fill(null), ...dias];
  while (celulas.length % 7) celulas.push(null);
  const realizados = treinos.filter((t) => t.status === "realizado");
  const convMes = realizados.flatMap((t) => t.participantes);
  const partMes = convMes.filter((p) => p.presenca === "presente").length;
  const baseMes = convMes.filter((p) => p.presenca === "presente" || p.presenca === "ausente").length;

  return (
    <>
      <Cabecalho
        titulo="Treinamentos"
        descricao={nomeMes(mes)}
        acoes={lider && <Link href={`/treinamentos/novo${mes !== hoje.slice(0, 7) ? `?data=${mes}-01` : ""}`} className="botao-primario">Novo treinamento</Link>}
      />
      {sp.excluido && <div className="mb-4"><Aviso tipo="sucesso">Treinamento excluído.</Aviso></div>}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="cartao p-3"><p className="rotulo">No mês</p><p className="text-2xl font-bold">{treinos.filter((t) => t.status !== "cancelado").length}</p></div>
        <div className="cartao p-3"><p className="rotulo">Realizados</p><p className="text-2xl font-bold">{realizados.length}</p></div>
        <div className="cartao p-3"><p className="rotulo">Participação</p><p className="text-2xl font-bold">{pct(baseMes ? Math.round((partMes / baseMes) * 1000) / 10 : null)}</p></div>
        <div className="cartao p-3"><p className="rotulo">Não realizados (passados)</p><p className={`text-2xl font-bold ${treinos.some((t) => t.status === "planejado" && dataDoTimestamp(t.inicio) < hoje) ? "text-amber-700" : ""}`}>{treinos.filter((t) => t.status === "planejado" && dataDoTimestamp(t.inicio) < hoje).length}</p></div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <section className="cartao p-4">
          <div className="mb-3 flex items-center justify-between">
            <Link href={`/treinamentos?mes=${mesVizinho(mes, -1)}`} className="botao-secundario px-3 py-1" aria-label="Mês anterior">‹</Link>
            <h2 className="font-bold">{nomeMes(mes)}</h2>
            <Link href={`/treinamentos?mes=${mesVizinho(mes, 1)}`} className="botao-secundario px-3 py-1" aria-label="Próximo mês">›</Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-slate-400">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {celulas.map((d, i) => (
              <div key={i} className={`min-h-[72px] rounded-lg border p-1 text-left ${!d ? "border-transparent" : d === hoje ? "border-marca-500 bg-marca-50" : "border-slate-100"}`}>
                {d && <span className="text-xs font-semibold text-slate-500">{parseISO(d).getDate()}</span>}
                {d && (porDia.get(d) ?? []).map((t) => (
                  <Link key={t.id} href={`/treinamentos/${t.id}`} title={t.nome} className={`mt-0.5 block truncate rounded px-1 py-0.5 text-[11px] font-medium ${t.status === "realizado" ? "bg-emerald-100 text-emerald-800" : t.status === "cancelado" ? "bg-slate-100 text-slate-400 line-through" : "bg-marca-100 text-marca-800"}`}>
                    {horaDoTimestamp(t.inicio)} {t.nome}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          {lider && (
            <section className="cartao p-4">
              <h2 className="font-bold">Quem precisa de desenvolvimento</h2>
              <p className="mb-3 text-xs text-slate-500">Treinamentos realizados nos últimos 90 dias. Critérios: participação abaixo de 80%, 2 faltas ou mais, nota média abaixo de 6 ou aproveitamento insuficiente.</p>
              {precisam.length === 0 ? (
                <p className="text-sm text-slate-500">{desenvolvimento.length ? "Ninguém fora dos critérios." : "Ainda não há treinamentos realizados com presença marcada."}</p>
              ) : (
                <ul className="space-y-2">
                  {precisam.map((d) => (
                    <li key={d.id} className="rounded-lg border border-red-100 bg-red-50/50 p-2 text-sm">
                      <Link href={`/equipe/${d.id}`} className="font-semibold text-marca-700 hover:underline">{d.nome}</Link>
                      <span className="block text-xs text-red-800">{d.motivos.join(" · ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="cartao overflow-hidden">
            <h2 className="px-4 pt-4 font-bold">Treinamentos do mês</h2>
            {treinos.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">Nenhum treinamento neste mês.{lider && " Use “Novo treinamento” para agendar."}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {treinos.map((t) => {
                  const pres = t.participantes.filter((p) => p.presenca === "presente").length;
                  const [cls, rot] = SELO_STATUS[t.status];
                  const atrasado = t.status === "planejado" && dataDoTimestamp(t.inicio) < hoje;
                  return (
                    <li key={t.id}>
                      <Link href={`/treinamentos/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{t.nome}</span>
                          <span className="block text-xs text-slate-500">
                            {parseISO(dataDoTimestamp(t.inicio)).toLocaleDateString("pt-BR")} às {horaDoTimestamp(t.inicio)} · {t.responsavel?.nome_completo ?? t.responsavel_nome ?? "—"}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className={atrasado ? "selo-amarelo" : cls}>{atrasado ? "Não marcado como realizado" : rot}</span>
                          <span className="text-xs text-slate-500">{lider ? `${pres}/${t.participantes.length} presentes` : ""}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
