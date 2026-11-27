"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehUUID, mensagemErro, timestampBR } from "@/lib/formato";

export type EstadoCompromisso = { erro?: string; campos?: Record<string, string> } | undefined;

const texto = (max: number, msg: string) => z.string().trim().max(max, msg).optional().transform((v) => (v ? v : null));

const schema = z.object({
  tipo: z.enum(["equipe", "lembrete"], { error: "Escolha se é reunião da equipe ou lembrete." }),
  titulo: z.string().trim().min(2, "Dê um título (ex.: Reunião de resultados).").max(120, "Título muito longo."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d/, "Escolha o horário.").transform((v) => v.slice(0, 5)),
  local: texto(200, "Local ou link muito longo."),
  participantes: texto(500, "Lista de participantes muito longa."),
  observacoes: texto(1000, "Observação muito longa."),
});

export async function criarCompromisso(_: EstadoCompromisso, form: FormData): Promise<EstadoCompromisso> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor usam a agenda interna." };
  const chaves = ["tipo", "titulo", "data", "hora", "local", "participantes", "observacoes"];
  const bruto = Object.fromEntries(chaves.map((k) => [k, (form.get(k) as string | null) ?? undefined]));
  const campos = Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, v ?? ""])) as Record<string, string>;
  const p = schema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message, campos };
  const { data, hora, ...resto } = p.data;
  const { error } = await supabase.from("compromissos").insert({ ...resto, data_hora: timestampBR(data, hora) });
  if (error) return { erro: mensagemErro(error), campos };
  revalidatePath("/reunioes");
  redirect(`/reunioes?periodo=semana&data=${data}&agendado=1`);
}

export async function concluirCompromisso(id: string, concluido: boolean): Promise<{ erro?: string }> {
  const { supabase } = await exigirPerfil();
  if (!ehUUID(id)) return { erro: "Compromisso inválido." };
  const { data, error } = await supabase.from("compromissos").update({ concluido }).eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode alterar este compromisso." };
  revalidatePath("/reunioes");
  return {};
}

export async function excluirCompromisso(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirPerfil();
  if (!ehUUID(id)) return { erro: "Compromisso inválido." };
  const { data, error } = await supabase.from("compromissos").delete().eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode excluir este compromisso." };
  revalidatePath("/reunioes");
  return {};
}
