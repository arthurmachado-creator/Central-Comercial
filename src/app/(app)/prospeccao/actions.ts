"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehUUID, hojeISO, mensagemErro, somarDias } from "@/lib/formato";

export type EstadoAtividade = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const CAMPOS_ATIVIDADE = [
  { k: "prospeccoes", l: "Prospecções" },
  { k: "ligacoes", l: "Ligações" },
  { k: "ligacoes_atendidas", l: "Atendidas" },
  { k: "whatsapp", l: "WhatsApp" },
  { k: "email", l: "E-mail" },
  { k: "linkedin", l: "LinkedIn" },
  { k: "mensagens", l: "Outras mensagens" },
  { k: "contatos_efetivos", l: "Contatos efetivos" },
  { k: "leads_trabalhados", l: "Leads trabalhados" },
  { k: "leads_qualificados", l: "Leads qualificados" },
] as const;

const qtd = z
  .string()
  .optional()
  .transform((v) => (v ? Number(v) : 0))
  .refine((v) => Number.isInteger(v) && v >= 0 && v <= 5000, "Use números inteiros de 0 a 5.000.");

const schema = z
  .object({
    id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Lançamento inválido."),
    colaborador_id: z.string().refine(ehUUID, "Colaborador inválido."),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
    cliente_id: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Cliente inválido."),
    prospeccoes: qtd, ligacoes: qtd, ligacoes_atendidas: qtd, mensagens: qtd, whatsapp: qtd, email: qtd, linkedin: qtd, contatos_efetivos: qtd, leads_trabalhados: qtd, leads_qualificados: qtd,
    observacoes: z.string().trim().max(300, "Observação muito longa (máximo 300).").optional().transform((v) => (v ? v : null)),
  })
  .superRefine((d, ctx) => {
    if (d.data > somarDias(hojeISO(), 1)) ctx.addIssue({ code: "custom", message: "Não dá para lançar atividade de um dia que ainda não chegou." });
    if (d.ligacoes_atendidas > d.ligacoes) ctx.addIssue({ code: "custom", message: "Ligações atendidas não pode ser maior que ligações feitas." });
    if (d.leads_qualificados > d.leads_trabalhados) ctx.addIssue({ code: "custom", message: "Leads qualificados não pode ser maior que leads trabalhados." });
    const total = d.prospeccoes + d.ligacoes + d.mensagens + d.whatsapp + d.email + d.linkedin + d.contatos_efetivos + d.leads_trabalhados;
    if (total === 0) ctx.addIssue({ code: "custom", message: "Preencha pelo menos um número." });
  });

export async function salvarAtividade(_: EstadoAtividade, form: FormData): Promise<EstadoAtividade> {
  const { supabase, perfil } = await exigirPerfil();
  const bruto = Object.fromEntries(["id", "colaborador_id", "data", "cliente_id", "observacoes", ...CAMPOS_ATIVIDADE.map((c) => c.k)].map((k) => [k, form.get(k) ?? undefined]));
  const p = schema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message };
  if (!ehLider(perfil) && p.data.colaborador_id !== perfil.id) return { erro: "Você só lança as próprias atividades." };
  const { id, ...dados } = p.data;
  const { error } = id ? await supabase.from("atividades_diarias").update(dados).eq("id", id) : await supabase.from("atividades_diarias").insert(dados);
  if (error) {
    if (error.code === "23505") return { erro: "Já existe um lançamento desta pessoa para este cliente neste dia. Edite o que já existe." };
    return { erro: mensagemErro(error) };
  }
  revalidatePath("/prospeccao");
  revalidatePath("/sdr");
  revalidatePath("/");
  return { ok: id ? "Atualizado." : "Lançado.", salvoEm: Date.now() };
}

export async function excluirAtividade(id: string): Promise<EstadoAtividade> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor excluem lançamentos. Corrija os números e salve." };
  if (!ehUUID(id)) return { erro: "Lançamento inválido." };
  const { error } = await supabase.from("atividades_diarias").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/prospeccao");
  revalidatePath("/sdr");
  return { ok: "Excluído.", salvoEm: Date.now() };
}
