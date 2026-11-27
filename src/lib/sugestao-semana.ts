import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DIAS_SEMANA, dataDoDia, lerModelo } from "@/lib/semanal";
import { somarDias, timestampBR } from "@/lib/formato";

export const MODELO_SUGESTAO = "claude-opus-5-5";

/** O que a IA devolve (e o que fica guardado em sugestoes_semana.conteudo) */
export const SugestaoSchema = z.object({
  resumo: z.string().describe("2 a 3 frases sobre como foi a semana de segunda a quinta."),
  dificuldades: z
    .array(
      z.object({
        tema: z.string().describe("Nome curto da dificuldade, ex.: Contorno de objeção de preço"),
        evidencia: z.string().describe("O que nas dailys, presença ou números mostra essa dificuldade (cite o dia)."),
        intensidade: z.enum(["alta", "media", "baixa"]),
      }),
    )
    .describe("De 1 a 4 dificuldades, da maior para a menor."),
  sugestoes: z
    .array(
      z.object({
        acao: z.string().describe("O que fazer, em uma frase."),
        como: z.string().describe("Como fazer na prática (formato, duração, quem conduz)."),
        quando: z.string().describe("Quando fazer, ex.: Roleplay de terça, kick-off de segunda."),
      }),
    )
    .describe("De 2 a 4 sugestões práticas ligadas às dificuldades."),
  ponto_positivo: z.string().describe("Algo que funcionou bem e vale manter."),
  foco_proxima_semana: z.string().describe("Uma frase com o foco recomendado para a próxima semana."),
  dados_suficientes: z.boolean().describe("false se as dailys quase não foram registradas e a análise ficou limitada."),
});
export type Sugestao = z.infer<typeof SugestaoSchema>;

const ROT_PRESENCA: Record<string, string> = { presente: "presente", atrasado: "atrasado", ausente: "faltou", justificada: "falta justificada", folga: "folga" };

/** Junta tudo o que aconteceu de segunda a quinta da equipe, em texto, para a IA ler */
export async function coletarSemana(supabase: SupabaseClient, equipeId: string, segunda: string): Promise<{ texto: string; temDailys: boolean }> {
  const quinta = somarDias(segunda, 3);
  const [{ data: equipe }, { data: modelosRaw }, { data: regs }, { data: obs }, { data: membros }, { data: resumo }, { data: metas }, { data: motivos }, { data: rituais }] = await Promise.all([
    supabase.from("equipes").select("nome").eq("id", equipeId).maybeSingle(),
    supabase.from("ritos_modelo").select("dia_semana, nome, objetivo, guia, campos"),
    supabase.from("ritos_registro").select("dia_semana, respostas").eq("equipe_id", equipeId).eq("semana", segunda).lte("dia_semana", 4),
    supabase.from("observacoes_dia").select("data, texto").eq("equipe_id", equipeId).gte("data", segunda).lte("data", quinta),
    supabase.from("colaboradores").select("id, nome_completo, funcao").eq("ativo", true).eq("equipe_id", equipeId),
    supabase.rpc("resumo_operacao", { p_inicio: segunda, p_fim: quinta, p_equipe: equipeId, p_colaborador: null }),
    supabase.rpc("atingimento_metas", { p_inicio: segunda, p_fim: quinta, p_equipe: equipeId }),
    supabase.rpc("motivos_perda_resumo", { p_inicio: segunda, p_fim: quinta, p_equipe: equipeId }),
    supabase.from("rituais").select("id, dia_semana, titulo").eq("ativo", true).lte("dia_semana", 4),
  ]);
  const pessoas = (membros ?? []) as { id: string; nome_completo: string; funcao: string }[];
  const ids = pessoas.map((p) => p.id);
  const nome = new Map(pessoas.map((p) => [p.id, p.nome_completo.split(" ")[0]]));
  const nenhum = ["00000000-0000-0000-0000-000000000000"];

  const [{ data: pres }, { data: presRito }, { data: treinos }] = await Promise.all([
    supabase.from("presencas").select("colaborador_id, data, status, justificativa").in("colaborador_id", ids.length ? ids : nenhum).gte("data", segunda).lte("data", quinta),
    supabase.from("ritual_presencas").select("ritual_id, data, colaborador_id, status").in("ritual_id", (rituais ?? []).map((r) => r.id).concat(nenhum)).gte("data", segunda).lte("data", quinta),
    supabase
      .from("treinamentos")
      .select("nome, tema, inicio, status, observacoes, participantes:treinamento_participantes(colaborador_id, presenca, nota, aproveitamento, observacoes)")
      .gte("inicio", timestampBR(segunda, "00:00"))
      .lt("inicio", timestampBR(somarDias(quinta, 1), "00:00")),
  ]);

  const modeloDe = new Map(((modelosRaw ?? []) as Parameters<typeof lerModelo>[0][]).map((x) => { const m = lerModelo(x); return [m.dia_semana, m] as const; }));
  const registros = new Map(((regs ?? []) as { dia_semana: number; respostas: Record<string, string> }[]).map((r) => [r.dia_semana, r.respostas]));
  const obsDe = new Map(((obs ?? []) as { data: string; texto: string }[]).map((o) => [o.data, o.texto]));
  const membrosSet = new Set(ids);

  const linhas: string[] = [];
  linhas.push(`EQUIPE: ${equipe?.nome ?? "—"} · ${pessoas.length} pessoas (${pessoas.map((p) => `${nome.get(p.id)} - ${p.funcao}`).join(", ")})`);
  linhas.push(`SEMANA: segunda ${segunda} a quinta ${quinta}`);
  let temDailys = false;

  for (const d of [1, 2, 3, 4]) {
    const data = dataDoDia(segunda, d);
    const m = modeloDe.get(d);
    linhas.push("", `## ${DIAS_SEMANA[d].toUpperCase()} (${data})${m ? ` · rito: ${m.nome}` : ""}`);
    const resp = registros.get(d);
    if (m && resp) {
      temDailys = true;
      m.campos.forEach((c) => { if (resp[c.id]) linhas.push(`- ${c.rotulo}: ${resp[c.id]}`); });
      if (resp.obs) linhas.push(`- Observações do rito: ${resp.obs}`);
    } else {
      linhas.push("- Rito não registrado.");
    }
    if (obsDe.get(data)) { temDailys = true; linhas.push(`- Observação do dia: ${obsDe.get(data)}`); }
    // Presença na daily
    const daily = ((presRito ?? []) as { ritual_id: string; data: string; colaborador_id: string; status: string }[]).filter((p) => p.data === data && membrosSet.has(p.colaborador_id));
    if (daily.length) {
      const faltou = daily.filter((p) => p.status === "ausente").map((p) => nome.get(p.colaborador_id));
      linhas.push(`- Daily: ${daily.filter((p) => p.status === "presente" || p.status === "atrasado").length} presentes${faltou.length ? `; não vieram: ${faltou.join(", ")}` : ""}`);
    }
    // Presença do dia
    const doDia = ((pres ?? []) as { colaborador_id: string; data: string; status: string; justificativa: string | null }[]).filter((p) => p.data === data && p.status !== "presente");
    if (doDia.length) linhas.push(`- Presença: ${doDia.map((p) => `${nome.get(p.colaborador_id)} ${ROT_PRESENCA[p.status] ?? p.status}${p.justificativa ? ` (${p.justificativa})` : ""}`).join("; ")}`);
  }

  const tr = (treinos ?? []) as unknown as {
    nome: string; tema: string | null; inicio: string; status: string; observacoes: string | null;
    participantes: { colaborador_id: string; presenca: string; nota: number | null; aproveitamento: string | null; observacoes: string | null }[];
  }[];
  linhas.push("", "## TREINAMENTOS DA SEMANA");
  if (!tr.length) linhas.push("- Nenhum treinamento cadastrado de segunda a quinta.");
  tr.forEach((t) => {
    const ps = (t.participantes ?? []).filter((p) => membrosSet.has(p.colaborador_id));
    const notas = ps.map((p) => p.nota).filter((n): n is number => n != null).map(Number);
    const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : null;
    const fracos = ps.filter((p) => p.aproveitamento === "insuficiente" || p.aproveitamento === "regular").map((p) => `${nome.get(p.colaborador_id)} (${p.aproveitamento})`);
    linhas.push(`- ${t.inicio.slice(0, 10)} · ${t.nome}${t.tema ? ` (${t.tema})` : ""} · ${t.status} · ${ps.filter((p) => p.presenca === "presente").length}/${ps.length} presentes${media ? ` · nota média ${media}` : ""}${fracos.length ? ` · aproveitamento baixo: ${fracos.join(", ")}` : ""}${t.observacoes ? ` · obs.: ${t.observacoes}` : ""}`);
    ps.filter((p) => p.observacoes).forEach((p) => linhas.push(`  - ${nome.get(p.colaborador_id)}: ${p.observacoes}`));
  });

  const r = (resumo ?? {}) as Record<string, number | null>;
  linhas.push("", "## NÚMEROS DE SEGUNDA A QUINTA");
  linhas.push(`- Prospecções ${r.prospeccoes ?? 0} · ligações ${r.ligacoes ?? 0} · contatos efetivos ${r.contatos_efetivos ?? 0}`);
  linhas.push(`- Reuniões agendadas ${r.reunioes_agendadas ?? 0} · realizadas ${r.reunioes_realizadas ?? 0} · no-show ${r.no_show ?? 0}`);
  linhas.push(`- Vendas ${r.vendas ?? 0} · faturamento R$ ${Number(r.faturamento ?? 0).toLocaleString("pt-BR")}`);
  const ms = (metas ?? []) as { nome: string; metrica: string; realizado: number; meta: number; atingimento: number; semaforo: string }[];
  const abaixo = ms.filter((x) => x.semaforo !== "verde");
  if (ms.length) linhas.push(`- Metas: ${ms.length - abaixo.length} de ${ms.length} no ritmo${abaixo.length ? `; abaixo: ${abaixo.map((x) => `${x.nome.split(" ")[0]} em ${x.metrica} (${Number(x.atingimento)}%)`).join(", ")}` : ""}`);
  const mot = (motivos ?? []) as { motivo: string; quantidade: number }[];
  if (mot.length) linhas.push(`- Motivos de perda: ${mot.map((x) => `${x.motivo} (${x.quantidade})`).join(", ")}`);

  return { texto: linhas.join("\n"), temDailys };
}

const SISTEMA = `Você apoia o gestor de um time comercial (SDRs, closers e vendedores) do Grupo Silva.
Toda sexta você lê o que foi registrado nas dailys e ritos de segunda a quinta, a presença, os treinamentos e os números,
e devolve onde o time teve mais dificuldade e sugestões práticas para melhorar.

Como escrever:
- Português do Brasil, direto, frases curtas, como um gestor experiente falando com outro.
- Baseie cada dificuldade no que está nos registros; cite o dia ou o dado. Não invente fatos, nomes ou números.
- Sugestões precisam caber na rotina do time (kick-off de segunda, roleplay de terça, ajuste de quarta, casos de quinta, fechamento de sexta)
  e dizer como fazer na prática.
- Se quase nada foi registrado, diga isso no resumo, marque dados_suficientes = false e sugira registrar as dailys.
- Fale de pessoas pelo primeiro nome só quando ajudar a ação (ex.: quem precisa de acompanhamento); nunca exponha alguém de forma negativa gratuita.`;

/** Pede à IA o resumo da semana. Lança erro com mensagem amigável se algo falhar. */
export async function pedirSugestao(textoSemana: string): Promise<Sugestao> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("SEM_CHAVE");
  const client = new Anthropic();
  const resposta = await client.beta.messages.parse({
    model: MODELO_SUGESTAO,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(SugestaoSchema) },
    system: SISTEMA,
    messages: [{ role: "user", content: `Registros da semana:\n\n${textoSemana}\n\nFaça o resumo da semana com as dificuldades e as sugestões.` }],
  });
  if (resposta.stop_reason === "refusal") throw new Error("RECUSA");
  if (!resposta.parsed_output) throw new Error("SEM_RESPOSTA");
  return resposta.parsed_output;
}
