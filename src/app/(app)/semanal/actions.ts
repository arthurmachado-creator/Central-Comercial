"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil } from "@/lib/sessao";
import { ehDataISO, ehUUID, mensagemErro, parseISO } from "@/lib/formato";

export type EstadoSemanal = { erro?: string; ok?: string; salvoEm?: number } | undefined;

const revalidar = () => revalidatePath("/semanal");

/** Registra (ou atualiza) as respostas de um rito da semana */
export async function salvarRito(_: EstadoSemanal, form: FormData): Promise<EstadoSemanal> {
  const { supabase } = await exigirPerfil();
  const equipe = String(form.get("equipe_id") ?? "");
  const semana = String(form.get("semana") ?? "");
  const dia = Number(form.get("dia_semana"));
  if (!ehUUID(equipe) || !ehDataISO(semana) || parseISO(semana).getDay() !== 1 || !(dia >= 1 && dia <= 5)) return { erro: "Dados do rito inválidos." };

  const respostas: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (!k.startsWith("campo_")) continue;
    const texto = String(v).trim();
    if (texto.length > 2000) return { erro: "Um dos campos passou de 2.000 caracteres." };
    if (texto) respostas[k.slice(6)] = texto;
  }
  if (Object.keys(respostas).length === 0) return { erro: "Preencha pelo menos um campo antes de registrar o rito." };

  const { error } = await supabase
    .from("ritos_registro")
    .upsert({ equipe_id: equipe, semana, dia_semana: dia, respostas }, { onConflict: "equipe_id,semana,dia_semana" });
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: "Rito registrado.", salvoEm: Date.now() };
}

/** Desfaz o registro de um rito (volta a ficar pendente) */
export async function apagarRito(equipe: string, semana: string, dia: number): Promise<EstadoSemanal> {
  const { supabase } = await exigirPerfil();
  if (!ehUUID(equipe) || !ehDataISO(semana)) return { erro: "Dados inválidos." };
  const { error } = await supabase.from("ritos_registro").delete().eq("equipe_id", equipe).eq("semana", semana).eq("dia_semana", dia);
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: "Registro apagado.", salvoEm: Date.now() };
}

export async function salvarObservacao(_: EstadoSemanal, form: FormData): Promise<EstadoSemanal> {
  const { supabase } = await exigirPerfil();
  const equipe = String(form.get("equipe_id") ?? "");
  const data = String(form.get("data") ?? "");
  const texto = String(form.get("texto") ?? "").trim();
  if (!ehUUID(equipe) || !ehDataISO(data)) return { erro: "Dados inválidos." };
  if (texto.length > 2000) return { erro: "Observação muito longa (máximo 2.000 caracteres)." };
  const { error } = texto
    ? await supabase.from("observacoes_dia").upsert({ equipe_id: equipe, data, texto }, { onConflict: "equipe_id,data" })
    : await supabase.from("observacoes_dia").delete().eq("equipe_id", equipe).eq("data", data);
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: texto ? "Observação salva." : "Observação apagada.", salvoEm: Date.now() };
}

const decisaoSchema = z.object({
  equipe_id: z.string().refine(ehUUID, "Equipe inválida."),
  texto: z.string().trim().min(3, "Descreva a decisão (mínimo 3 letras).").max(500, "Decisão muito longa (máximo 500)."),
  responsavel: z.string().trim().max(120, "Nome muito longo.").optional().transform((v) => (v ? v : null)),
  prazo: z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehDataISO(v), "Prazo inválido."),
  dia_semana: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (v >= 1 && v <= 5), "Rito inválido."),
});

export async function criarDecisao(_: EstadoSemanal, form: FormData): Promise<EstadoSemanal> {
  const { supabase } = await exigirPerfil();
  const p = decisaoSchema.safeParse(Object.fromEntries(["equipe_id", "texto", "responsavel", "prazo", "dia_semana"].map((k) => [k, form.get(k) ?? undefined])));
  if (!p.success) return { erro: p.error.issues[0].message };
  const { error } = await supabase.from("decisoes").insert(p.data);
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: "Decisão registrada.", salvoEm: Date.now() };
}

export async function mudarDecisao(id: string, status: "aberta" | "cumprida" | "cancelada"): Promise<EstadoSemanal> {
  const { supabase } = await exigirPerfil();
  if (!ehUUID(id) || !["aberta", "cumprida", "cancelada"].includes(status)) return { erro: "Dados inválidos." };
  const { data, error } = await supabase.from("decisoes").update({ status }).eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não tem permissão para alterar esta decisão." };
  revalidar();
  return { ok: "Atualizado.", salvoEm: Date.now() };
}

/** Lápis do card: o administrador edita só o nome e a descrição do rito */
export async function editarCartao(_: EstadoSemanal, form: FormData): Promise<EstadoSemanal> {
  const { supabase, perfil } = await exigirPerfil();
  if (!perfil.admin_sistema) return { erro: "Só o administrador do sistema ajusta os ritos da semana." };
  const dia = Number(form.get("dia_semana"));
  const nome = String(form.get("nome") ?? "").trim();
  const objetivo = String(form.get("objetivo") ?? "").trim();
  if (!(dia >= 1 && dia <= 5)) return { erro: "Rito inválido." };
  if (nome.length < 2 || nome.length > 60) return { erro: "O nome precisa ter de 2 a 60 caracteres." };
  if (objetivo.length > 300) return { erro: "A descrição passou de 300 caracteres." };
  const { data, error } = await supabase.from("ritos_modelo").update({ nome, objetivo }).eq("dia_semana", dia).select("dia_semana");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Só o administrador do sistema ajusta os ritos da semana." };
  revalidar();
  return { ok: "Card atualizado.", salvoEm: Date.now() };
}

/** Lápis do administrador: edita nome, objetivo, passos do guia e campos de um rito */
export async function editarModelo(_: EstadoSemanal, form: FormData): Promise<EstadoSemanal> {
  const { supabase, perfil } = await exigirPerfil();
  if (!perfil.admin_sistema) return { erro: "Só o administrador do sistema ajusta os ritos da semana." };
  const dia = Number(form.get("dia_semana"));
  const nome = String(form.get("nome") ?? "").trim();
  const objetivo = String(form.get("objetivo") ?? "").trim();
  const linhas = (campo: string) =>
    String(form.get(campo) ?? "")
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*(\d+[.)]|[-•*])\s*/, "").trim())
      .filter(Boolean);
  const guia = linhas("guia");
  const rotulos = linhas("campos");
  if (!(dia >= 1 && dia <= 5)) return { erro: "Rito inválido." };
  if (nome.length < 2 || nome.length > 60) return { erro: "O nome do rito precisa ter de 2 a 60 caracteres." };
  if (objetivo.length > 300) return { erro: "A descrição passou de 300 caracteres." };
  if (guia.length > 10) return { erro: "Use no máximo 10 passos em “Como fazer este rito”." };
  if (rotulos.length === 0) return { erro: "Deixe pelo menos um campo para o gestor preencher." };
  if (rotulos.length > 10 || rotulos.some((r) => r.length > 120)) return { erro: "Use no máximo 10 campos, cada um com até 120 caracteres." };

  // Mantém o identificador de cada campo pela posição, para as respostas antigas continuarem no lugar
  const { data: atual } = await supabase.from("ritos_modelo").select("campos").eq("dia_semana", dia).maybeSingle();
  const idsAtuais = Array.isArray(atual?.campos) ? (atual!.campos as { id: string }[]).map((c) => c.id) : [];
  let proximo = Math.max(0, ...idsAtuais.map((i) => Number(String(i).replace(/\D/g, "")) || 0)) + 1;
  const campos = rotulos.map((rotulo, i) => ({ id: idsAtuais[i] ?? `c${proximo++}`, rotulo }));

  const { data, error } = await supabase.from("ritos_modelo").update({ nome, objetivo, guia, campos }).eq("dia_semana", dia).select("dia_semana");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Só o administrador do sistema ajusta os ritos da semana." };
  revalidar();
  return { ok: "Rito atualizado para todas as equipes.", salvoEm: Date.now() };
}
