"use server";

import { revalidatePath } from "next/cache";
import { exigirGestor, exigirPerfil, ehLider } from "@/lib/sessao";
import { ehDataISO, ehUUID, hojeISO, lerMoeda, mensagemErro, parseISO, somarDias } from "@/lib/formato";

export type EstadoMetaPainel = { erro?: string; ok?: string } | undefined;

function revalidar() {
  revalidatePath("/sdr");
  revalidatePath("/vendas");
  revalidatePath("/performance");
  revalidatePath("/metas");
}

/** Meta total do time no painel (valor por mês) */
export async function salvarMetaTime(chave: "sdr_reunioes_feitas" | "vendas_faturamento", valorTexto: string): Promise<EstadoMetaPainel> {
  const { supabase } = await exigirGestor();
  if (chave !== "sdr_reunioes_feitas" && chave !== "vendas_faturamento") return { erro: "Meta inválida." };
  const valor = lerMoeda(valorTexto);
  if (valor === null || !Number.isFinite(valor) || valor <= 0) return { erro: "Informe um valor maior que zero." };
  const { error } = await supabase.from("metas_painel").upsert({ chave, valor }, { onConflict: "chave" });
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: "Meta salva." };
}

/**
 * Meta individual mensal (ex.: faturamento do closer, reuniões feitas do SDR).
 * Se já existe uma meta individual vigente da mesma métrica, atualiza o valor; senão cria a partir do 1º dia do mês.
 */
export async function salvarMetaIndividual(colaboradorId: string, metrica: "faturamento" | "reunioes_realizadas", valorTexto: string): Promise<EstadoMetaPainel> {
  const { supabase } = await exigirGestor();
  if (!ehUUID(colaboradorId)) return { erro: "Colaborador inválido." };
  if (metrica !== "faturamento" && metrica !== "reunioes_realizadas") return { erro: "Métrica inválida." };
  const valor = lerMoeda(valorTexto);
  if (valor === null || !Number.isFinite(valor) || valor <= 0) return { erro: "Informe um valor maior que zero." };
  if (metrica === "reunioes_realizadas" && !Number.isInteger(valor)) return { erro: "Use um número inteiro de reuniões." };

  const hoje = hojeISO();
  const { data: existentes } = await supabase
    .from("metas")
    .select("id, vigencia_inicio, vigencia_fim")
    .eq("escopo", "individual")
    .eq("colaborador_id", colaboradorId)
    .eq("metrica", metrica)
    .eq("periodo", "mensal")
    .lte("vigencia_inicio", hoje)
    .order("vigencia_inicio", { ascending: false });
  const vigente = (existentes ?? []).find((m) => !m.vigencia_fim || m.vigencia_fim >= hoje);

  const { error } = vigente
    ? await supabase.from("metas").update({ valor }).eq("id", vigente.id)
    : await supabase.from("metas").insert({
        escopo: "individual",
        colaborador_id: colaboradorId,
        metrica,
        periodo: "mensal",
        valor,
        vigencia_inicio: `${hoje.slice(0, 7)}-01`,
      });
  if (error) return { erro: mensagemErro(error) };
  revalidar();
  return { ok: "Meta salva." };
}

/** Lê a meta individual mensal vigente (para mostrar no cadastro) */
export async function lerMetaIndividualMensal(colaboradorId: string, metrica: string): Promise<number | null> {
  const { supabase } = await exigirGestor();
  const hoje = hojeISO();
  const { data } = await supabase
    .from("metas")
    .select("valor, vigencia_fim")
    .eq("escopo", "individual")
    .eq("colaborador_id", colaboradorId)
    .eq("metrica", metrica)
    .eq("periodo", "mensal")
    .lte("vigencia_inicio", hoje)
    .order("vigencia_inicio", { ascending: false });
  const v = (data ?? []).find((m) => !m.vigencia_fim || m.vigencia_fim >= somarDias(hoje, 0));
  return v ? Number(v.valor) : null;
}

/** Meta semanal de vendas do vendedor (segunda a sexta), alinhada individualmente pelo líder */
export async function salvarMetaSemanal(colaboradorId: string, segunda: string, valorTexto: string): Promise<EstadoMetaPainel> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor definem a meta semanal." };
  if (!ehUUID(colaboradorId)) return { erro: "Colaborador inválido." };
  if (!ehDataISO(segunda) || parseISO(segunda).getDay() !== 1) return { erro: "Semana inválida." };
  const valor = lerMoeda(valorTexto);
  if (valor === null || !Number.isFinite(valor) || valor <= 0) return { erro: "Informe um valor maior que zero. Ex.: 10.000,00" };
  const { data, error } = await supabase
    .from("metas_semanais")
    .upsert({ colaborador_id: colaboradorId, semana: segunda, valor }, { onConflict: "colaborador_id,semana" })
    .select("semana");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode definir a meta desta pessoa." };
  revalidar();
  revalidatePath(`/equipe/${colaboradorId}`);
  return { ok: "Meta semanal salva." };
}

/** Meta semanal (segunda) ou diária (o dia) de reuniões feitas do SDR, alinhada individualmente pelo líder */
export async function salvarMetaSdr(colaboradorId: string, periodo: "semanal" | "diaria", inicio: string, valorTexto: string): Promise<EstadoMetaPainel> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor definem as metas do SDR." };
  if (!ehUUID(colaboradorId)) return { erro: "Colaborador inválido." };
  if (periodo !== "semanal" && periodo !== "diaria") return { erro: "Período inválido." };
  if (!ehDataISO(inicio) || (periodo === "semanal" && parseISO(inicio).getDay() !== 1)) return { erro: "Data inválida." };
  const valor = Number(String(valorTexto).trim().replace(/\./g, "").replace(",", "."));
  if (!Number.isInteger(valor) || valor <= 0 || valor > 10000) return { erro: "Informe um número inteiro de reuniões, maior que zero." };
  const { data, error } = await supabase
    .from("metas_sdr")
    .upsert({ colaborador_id: colaboradorId, periodo, inicio, valor }, { onConflict: "colaborador_id,periodo,inicio" })
    .select("inicio");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode definir a meta desta pessoa." };
  revalidar();
  return { ok: "Meta salva." };
}
