import Link from "next/link";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehDataISO, hojeISO, parseISO, somarDias } from "@/lib/formato";
import { DIAS, dataNaSemana, horaQuadro, segundaDaSemana, type Ritual } from "@/lib/rotina";

export const metadata = { title: "Rotina do time" };

export default async function RotinaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const segunda = segundaDaSemana(ehDataISO(sp.semana) ? sp.semana : hoje);
  const domingo = somarDias(segunda, 6);
  const lider = ehLider(perfil);

  const [{ data: ritRaw }, { data: chamadas }, { count: convocados }] = await Promise.all([
    supabase.from("rituais").select("*").eq("ativo", true).order("dia_semana").order("hora"),
    supabase.from("ritual_presencas").select("ritual_id, data, colaborador_id, status").gte("data", segunda).lte("data", domingo),
    supabase.from("colaboradores").select("id", { count: "exact", head: true }).eq("ativo", true).neq("funcao", "gestor"),
  ]);
  const rituais = (ritRaw ?? []) as Ritual[];
  const resumo = new Map<string, { presentes: number; registrados: number; meu: string | null }>();
  (chamadas ?? []).forEach((c) => {
    const k = `${c.ritual_id}|${c.data}`;
    const r = resumo.get(k) ?? { presentes: 0, registrados: 0, meu: null };
    r.registrados++;
    if (c.status === "presente" || c.status === "atrasado") r.presentes++;
    if (c.colaborador_id === perfil.id) r.meu = c.status;
    resumo.set(k, r);
  });
  const fmt = (iso: string) => parseISO(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const semanaAtual = segunda === segundaDaSemana(hoje);
  const ROT_MEU: Record<string, string> = { presente: "Você estava presente", atrasado: "Você chegou atrasado", ausente: "Você faltou", justificado: "Falta justificada" };

  return (
    <div className="-mx-4 -my-6 min-h-[calc(100vh-56px)] bg-[radial-gradient(ellipse_at_bottom_left,rgba(200,212,58,0.16),transparent_60%)] px-4 py-8 sm:-mx-6 sm:px-6 lg:-mx-8 lg:-my-8 lg:min-h-screen lg:px-8 lg:py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-marca-600">Grupo Silva</p>
          <h1 className="font-display text-5xl uppercase leading-none text-slate-900 sm:text-7xl">Rotina do time</h1>
          <p className="mt-2 text-lg text-slate-600">{semanaAtual ? "A nossa semana" : `Semana de ${fmt(segunda)} a ${fmt(domingo)}`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/rotina?semana=${somarDias(segunda, -7)}`} className="botao-secundario" aria-label="Semana anterior">‹ Anterior</Link>
          {!semanaAtual && <Link href="/rotina" className="botao-secundario">Esta semana</Link>}
          <Link href={`/rotina?semana=${somarDias(segunda, 7)}`} className="botao-secundario" aria-label="Próxima semana">Próxima ›</Link>
          {perfil.nivel_acesso === "gestor" && <Link href="/rotina/configurar" className="botao-primario">Editar rotina</Link>}
        </div>
      </header>

      {rituais.length === 0 ? (
        <div className="cartao p-8 text-center text-slate-500">
          Nenhum encontro na rotina. {perfil.nivel_acesso === "gestor" && <Link href="/rotina/configurar" className="font-semibold text-marca-600 hover:underline">Montar a rotina</Link>}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {rituais.map((r) => {
            const data = dataNaSemana(segunda, r.dia_semana);
            const s = resumo.get(`${r.id}|${data}`);
            const passou = data <= hoje;
            const eHoje = data === hoje;
            const claro = r.destaque;
            return (
              <Link
                key={r.id}
                href={`/rotina/${r.id}?data=${data}`}
                className={`group flex min-h-[300px] flex-col rounded-2xl border p-6 transition hover:-translate-y-0.5 focus-visible:-translate-y-0.5 ${
                  claro ? "border-marca-600 bg-marca-600 text-tinta hover:bg-marca-700" : "border-slate-200 bg-white text-slate-900 hover:border-marca-600"
                } ${eHoje ? "ring-2 ring-marca-600 ring-offset-4 ring-offset-slate-100" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={`font-display text-2xl uppercase tracking-wide ${claro ? "text-tinta" : "text-marca-600"}`}>{DIAS[r.dia_semana]}</p>
                  <span className={`text-xs font-semibold ${claro ? "text-tinta/70" : "text-slate-500"}`}>{eHoje ? "Hoje" : fmt(data)}</span>
                </div>
                <p className={`mt-4 font-display text-6xl leading-none ${claro ? "text-tinta" : "text-slate-900"}`}>{horaQuadro(r.hora)}</p>
                <div className="mt-auto pt-8">
                  <p className={`text-sm font-bold uppercase tracking-[0.15em] ${claro ? "text-tinta" : "text-marca-600"}`}>{r.titulo}</p>
                  {r.local && <p className={`mt-2 text-base font-medium ${claro ? "text-tinta" : "text-slate-800"}`}>{r.local}</p>}
                  {r.local_detalhe && <p className={`text-sm ${claro ? "text-tinta/70" : "text-slate-500"}`}>{r.local_detalhe}</p>}
                  <p className={`mt-4 border-t pt-3 text-xs font-semibold ${claro ? "border-tinta/20 text-tinta/80" : "border-slate-200 text-slate-500"}`}>
                    {lider
                      ? s
                        ? `${s.presentes} de ${convocados ?? s.registrados} presentes · ver chamada`
                        : passou
                          ? "Chamada pendente · abrir lista"
                          : "Abrir lista"
                      : s?.meu
                        ? ROT_MEU[s.meu]
                        : passou
                          ? "Sem registro"
                          : "Ver encontro"}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
