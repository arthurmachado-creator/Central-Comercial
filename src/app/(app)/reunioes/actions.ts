"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehUUID, lerMoeda, mensagemErro, timestampBR } from "@/lib/formato";

export type EstadoReuniao = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const uuidOpc = z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Seleção inválida.");
const textoOpc = (max: number) => z.string().trim().max(max, `Texto muito longo (máximo ${max}).`).optional().transform((v) => (v ? v : null));

const reuniaoSchema = z
  .object({
    id: uuidOpc,
    lead_nome: z.string().trim().min(2, "Informe o nome do lead.").max(120, "Nome muito longo."),
    empresa: textoOpc(120),
    lead_email: z.string().trim().toLowerCase().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "E-mail do lead inválido."),
    lead_telefone: textoOpc(30),
    cliente_id: uuidOpc,
    sdr_id: uuidOpc,
    closer_id: uuidOpc,
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data da reunião."),
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d/, "Escolha o horário.").transform((v) => v.slice(0, 5)),
    observacoes: textoOpc(1000),
  })
  .refine((d) => d.sdr_id || d.closer_id, { message: "Informe o SDR ou o vendedor responsável." });

function revalidar(id?: string) {
  revalidatePath("/reunioes");
  if (id) revalidatePath(`/reunioes/${id}`);
  revalidatePath("/sdr");
  revalidatePath("/vendas");
  revalidatePath("/");
}

export async function salvarReuniao(_: EstadoReuniao, form: FormData): Promise<EstadoReuniao> {
  const { supabase, perfil } = await exigirPerfil();
  const p = reuniaoSchema.safeParse(
    Object.fromEntries(["id", "lead_nome", "empresa", "lead_email", "lead_telefone", "cliente_id", "sdr_id", "closer_id", "data", "hora", "observacoes"].map((k) => [k, form.get(k) ?? undefined])),
  );
  if (!p.success) return { erro: p.error.issues[0].message };
  const { id, data, hora, ...resto } = p.data;
  if (!ehLider(perfil) && resto.sdr_id !== perfil.id && resto.closer_id !== perfil.id)
    return { erro: "Você precisa ser o SDR ou o vendedor desta reunião." };
  const registro = { ...resto, data_hora: timestampBR(data, hora) };

  if (id) {
    const { error } = await supabase.from("reunioes").update(registro).eq("id", id);
    if (error) return { erro: mensagemErro(error) };
    revalidar(id);
    return { ok: "Reunião atualizada.", salvoEm: Date.now() };
  }
  const { data: nova, error } = await supabase.from("reunioes").insert(registro).select("id").single();
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  redirect(`/reunioes/${nova.id}?criada=1`);
}

const STATUS_RAPIDO = ["agendada", "confirmada", "realizada", "no_show", "cancelada"] as const;

export async function mudarStatus(form: FormData) {
  const { supabase } = await exigirPerfil();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!ehUUID(id) || !STATUS_RAPIDO.includes(status as (typeof STATUS_RAPIDO)[number])) return;
  // Fora de "realizada" a reunião não pode ter resultado de venda/perda
  const dados = status === "realizada" ? { status } : { status, resultado: "pendente", valor: null, motivo_perda_id: null };
  await supabase.from("reunioes").update(dados).eq("id", id);
  revalidar(id);
}

const resultadoSchema = z
  .object({
    id: z.string().refine(ehUUID, "Reunião inválida."),
    resultado: z.enum(["pendente", "em_negociacao", "proposta_enviada", "venda", "perdida", "sem_fit"], { errorMap: () => ({ message: "Escolha o resultado." }) }),
    proposta_enviada: z.string().optional().transform((v) => v === "on"),
    valor: z.string().optional().transform(lerMoeda).refine((v) => v === null || (Number.isFinite(v) && v >= 0), "Valor inválido. Use, por exemplo, 12.000,00."),
    motivo_perda_id: uuidOpc,
  })
  .superRefine((d, ctx) => {
    if (d.resultado === "venda" && !(d.valor && d.valor > 0)) ctx.addIssue({ code: "custom", message: "Informe o valor da venda." });
    if (d.resultado === "perdida" && !d.motivo_perda_id) ctx.addIssue({ code: "custom", message: "Informe o motivo da perda." });
  })
  .transform((d) => ({
    ...d,
    proposta_enviada: d.proposta_enviada || d.resultado === "proposta_enviada" || d.resultado === "venda",
    motivo_perda_id: d.resultado === "perdida" ? d.motivo_perda_id : null,
  }));

export async function salvarResultado(_: EstadoReuniao, form: FormData): Promise<EstadoReuniao> {
  const { supabase } = await exigirPerfil();
  const p = resultadoSchema.safeParse(Object.fromEntries(["id", "resultado", "proposta_enviada", "valor", "motivo_perda_id"].map((k) => [k, form.get(k) ?? undefined])));
  if (!p.success) return { erro: p.error.issues[0].message };
  const { id, ...dados } = p.data;
  const { data, error } = await supabase.from("reunioes").update({ ...dados, status: "realizada" }).eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não tem permissão para alterar esta reunião." };
  revalidar(id);
  return { ok: dados.resultado === "venda" ? "Venda registrada." : "Resultado salvo.", salvoEm: Date.now() };
}

export async function remarcar(_: EstadoReuniao, form: FormData): Promise<EstadoReuniao> {
  const { supabase } = await exigirPerfil();
  const id = String(form.get("id") ?? "");
  const data = String(form.get("data") ?? "");
  const hora = String(form.get("hora") ?? "").slice(0, 5);
  if (!ehUUID(id)) return { erro: "Reunião inválida." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { erro: "Escolha a nova data e o novo horário." };
  const { data: orig } = await supabase.from("reunioes").select("*").eq("id", id).maybeSingle();
  if (!orig) return { erro: "Reunião não encontrada." };
  const { data: nova, error } = await supabase
    .from("reunioes")
    .insert({
      lead_nome: orig.lead_nome, empresa: orig.empresa, lead_email: orig.lead_email, lead_telefone: orig.lead_telefone,
      cliente_id: orig.cliente_id, sdr_id: orig.sdr_id, closer_id: orig.closer_id, agendada_em: orig.agendada_em,
      data_hora: timestampBR(data, hora), observacoes: orig.observacoes, reuniao_origem_id: orig.reuniao_origem_id ?? orig.id,
    })
    .select("id")
    .single();
  if (error) return { erro: mensagemErro(error) };
  await supabase.from("reunioes").update({ status: "remarcada", resultado: "pendente", valor: null, motivo_perda_id: null }).eq("id", id);
  revalidar(id);
  redirect(`/reunioes/${nova.id}?remarcada=1`);
}

export async function excluirReuniao(id: string): Promise<EstadoReuniao> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor excluem reuniões. Use “Cancelada” para registrar que não vai acontecer." };
  if (!ehUUID(id)) return { erro: "Reunião inválida." };
  const { error } = await supabase.from("reunioes").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  redirect("/reunioes?excluida=1");
}
