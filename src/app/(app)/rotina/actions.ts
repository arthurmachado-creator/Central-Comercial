"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, exigirGestor, ehLider } from "@/lib/sessao";
import { ehDataISO, ehUUID, mensagemErro } from "@/lib/formato";

export type EstadoRotina = { erro?: string; ok?: string; salvoEm?: number } | undefined;
const STATUS = ["presente", "atrasado", "ausente", "justificado"] as const;
export type StatusChamada = (typeof STATUS)[number];

function erroChamada(e: { code?: string; message?: string }) {
  if ((e.message ?? "").includes("DIA_ERRADO")) return "Esta data não é o dia deste encontro.";
  return mensagemErro(e);
}

type Cliente = Awaited<ReturnType<typeof exigirPerfil>>["supabase"];

/** É a daily do dia? (o primeiro encontro ativo daquele dia da semana, a mesma regra da tela Presença) */
async function ehDailyDoDia(supabase: Cliente, ritualId: string, data: string) {
  const diaSemana = ((new Date(`${data}T12:00:00`).getDay() + 6) % 7) + 1;
  const { data: primeiro } = await supabase.from("rituais").select("id").eq("ativo", true).eq("dia_semana", diaSemana).order("hora").limit(1).maybeSingle();
  return primeiro?.id === ritualId;
}

/**
 * Daily → Presença do dia. Não apaga nem rebaixa o que já foi lançado na Presença:
 * - esteve na daily: vira "presente" (se não havia registro ou estava como falta; atraso continua atraso);
 * - não veio: vira "ausente" só se ainda não havia registro (dá para trocar para "chegou depois" na Presença);
 * - justificou: vira "falta justificada" só se ainda não havia registro.
 */
async function sincronizarPresenca(supabase: Cliente, data: string, ids: string[], status: StatusChamada, observacao: string | null) {
  if (!ids.length) return;
  const { data: existentes } = await supabase.from("presencas").select("colaborador_id, status").eq("data", data).in("colaborador_id", ids);
  const atual = new Map((existentes ?? []).map((p) => [p.colaborador_id, p.status as string]));
  const linhas = ids.flatMap((id) => {
    const tem = atual.get(id);
    if (status === "presente" || status === "atrasado") {
      if (!tem || tem === "ausente") return [{ colaborador_id: id, data, status: status === "atrasado" ? "atrasado" : "presente" }];
      return [];
    }
    if (tem) return [];
    if (status === "ausente") return [{ colaborador_id: id, data, status: "ausente" }];
    return [{ colaborador_id: id, data, status: "justificada", justificativa: observacao || "Justificado na daily" }];
  });
  if (linhas.length) await supabase.from("presencas").upsert(linhas, { onConflict: "colaborador_id,data" });
}

function revalidarPresenca(ritualId: string) {
  ["/rotina", `/rotina/${ritualId}`, "/presenca", "/semanal", "/"].forEach((c) => revalidatePath(c));
}

/** Marca (ou limpa, com status null) a presença de uma pessoa num encontro */
export async function marcarChamada(ritualId: string, data: string, colaboradorId: string, status: StatusChamada | null, observacao?: string | null): Promise<EstadoRotina> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor fazem a chamada." };
  if (!ehUUID(ritualId) || !ehUUID(colaboradorId) || !ehDataISO(data)) return { erro: "Dados inválidos." };
  if (status !== null && !STATUS.includes(status)) return { erro: "Status inválido." };
  const obs = observacao?.trim() ? observacao.trim().slice(0, 300) : null;

  const { error } =
    status === null
      ? await supabase.from("ritual_presencas").delete().eq("ritual_id", ritualId).eq("data", data).eq("colaborador_id", colaboradorId)
      : await supabase
          .from("ritual_presencas")
          .upsert({ ritual_id: ritualId, data, colaborador_id: colaboradorId, status, observacao: obs }, { onConflict: "ritual_id,data,colaborador_id" });
  if (error) return { erro: erroChamada(error) };
  // Daily do dia: leva para a Presença também
  if (status !== null && (await ehDailyDoDia(supabase, ritualId, data))) await sincronizarPresenca(supabase, data, [colaboradorId], status, obs);
  revalidarPresenca(ritualId);
  return { ok: "Salvo", salvoEm: Date.now() };
}

export async function marcarTodosPresentes(form: FormData) {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return;
  const ritualId = String(form.get("ritual_id") ?? "");
  const data = String(form.get("data") ?? "");
  const ids = form.getAll("ids").map(String).filter(ehUUID);
  if (!ehUUID(ritualId) || !ehDataISO(data) || !ids.length) return;
  await supabase
    .from("ritual_presencas")
    .upsert(ids.map((colaborador_id) => ({ ritual_id: ritualId, data, colaborador_id, status: "presente" })), {
      onConflict: "ritual_id,data,colaborador_id",
      ignoreDuplicates: true,
    });
  if (await ehDailyDoDia(supabase, ritualId, data)) await sincronizarPresenca(supabase, data, ids, "presente", null);
  revalidarPresenca(ritualId);
}

const ritualSchema = z.object({
  id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Encontro inválido."),
  dia_semana: z.coerce.number().int().min(1, "Escolha o dia.").max(7, "Escolha o dia."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d/, "Escolha o horário.").transform((v) => v.slice(0, 5)),
  titulo: z.string().trim().min(2, "Dê um nome ao encontro (ex.: Daily).").max(40, "Nome muito longo (máximo 40)."),
  local: z.string().trim().max(60, "Local muito longo.").optional().transform((v) => (v ? v : null)),
  local_detalhe: z.string().trim().max(60, "Detalhe muito longo.").optional().transform((v) => (v ? v : null)),
  destaque: z.string().optional().transform((v) => v === "on"),
  ativo: z.string().optional().transform((v) => v === "on"),
});

export async function salvarRitual(_: EstadoRotina, form: FormData): Promise<EstadoRotina> {
  const { supabase } = await exigirGestor();
  const p = ritualSchema.safeParse(Object.fromEntries(["id", "dia_semana", "hora", "titulo", "local", "local_detalhe", "destaque", "ativo"].map((k) => [k, form.get(k) ?? undefined])));
  if (!p.success) return { erro: p.error.issues[0].message };
  const { id, ...dados } = p.data;
  const { error } = id ? await supabase.from("rituais").update(dados).eq("id", id) : await supabase.from("rituais").insert(dados);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/rotina");
  revalidatePath("/rotina/configurar");
  return { ok: id ? "Encontro atualizado." : "Encontro criado.", salvoEm: Date.now() };
}

export async function excluirRitual(id: string): Promise<EstadoRotina> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(id)) return { erro: "Encontro inválido." };
  const { count } = await supabase.from("ritual_presencas").select("ritual_id", { count: "exact", head: true }).eq("ritual_id", id);
  if ((count ?? 0) > 0) return { erro: "Este encontro já tem chamadas registradas. Desative em vez de excluir, para não perder o histórico." };
  const { error } = await supabase.from("rituais").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/rotina");
  redirect("/rotina/configurar?excluido=1");
}
