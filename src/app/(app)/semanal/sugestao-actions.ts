"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehDataISO, ehUUID, mensagemErro } from "@/lib/formato";
import { coletarSemana, pedirSugestao, MODELO_SUGESTAO, type Sugestao } from "@/lib/sugestao-semana";

export type ResultadoSugestao = { ok: true; conteudo: Sugestao; geradoEm: string } | { ok: false; erro: string };

/** Lê as dailys de segunda a quinta da equipe, pede o resumo à IA e guarda para a semana */
export async function gerarSugestaoSemana(equipeId: string, segunda: string): Promise<ResultadoSugestao> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { ok: false, erro: "Só gestor e supervisor geram a sugestão da semana." };
  if (!ehUUID(equipeId) || !ehDataISO(segunda)) return { ok: false, erro: "Semana inválida." };

  const { data: pode } = await supabase.rpc("pode_gerir_equipe", { p_equipe: equipeId });
  if (pode === false) return { ok: false, erro: "Você não gere esta equipe." };

  const { texto } = await coletarSemana(supabase, equipeId, segunda);
  let conteudo: Sugestao;
  try {
    conteudo = await pedirSugestao(texto);
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "SEM_CHAVE") return { ok: false, erro: "A IA ainda não está ligada: falta a chave ANTHROPIC_API_KEY na Vercel." };
    if (m === "RECUSA" || m === "SEM_RESPOSTA") return { ok: false, erro: "A IA não conseguiu montar o resumo desta vez. Tente de novo." };
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, erro: "A chave da IA (ANTHROPIC_API_KEY) está inválida. Confira na Vercel." };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, erro: "Muitos pedidos à IA agora. Espere um minuto e tente de novo." };
    if (e instanceof Anthropic.APIError) return { ok: false, erro: `A IA está indisponível agora (erro ${e.status}). Tente de novo em alguns minutos.` };
    return { ok: false, erro: "Não foi possível falar com a IA. Tente de novo." };
  }

  const { data, error } = await supabase
    .from("sugestoes_semana")
    .upsert({ equipe_id: equipeId, semana: segunda, conteudo, modelo: MODELO_SUGESTAO }, { onConflict: "equipe_id,semana" })
    .select("gerado_em")
    .single();
  if (error) return { ok: false, erro: mensagemErro(error) };
  revalidatePath("/semanal");
  return { ok: true, conteudo, geradoEm: data.gerado_em };
}
