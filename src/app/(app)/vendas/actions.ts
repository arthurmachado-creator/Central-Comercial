"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPerfil, ehLider } from "@/lib/sessao";
import { ehUUID, hojeISO, lerMoeda, mensagemErro, somarDias, timestampBR } from "@/lib/formato";

export type EstadoVenda = { erro?: string; campos?: Record<string, string> } | undefined;

const uuidOpc = z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || ehUUID(v), "Seleção inválida.");

const vendaSchema = z.object({
  closer_id: z.string().refine(ehUUID, "Escolha o vendedor."),
  lead_nome: z.string().trim().min(2, "Informe o cliente (nome do lead ou da empresa).").max(120, "Nome muito longo."),
  empresa: z.string().trim().max(120, "Empresa muito longa.").optional().transform((v) => (v ? v : null)),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data da venda."),
  valor: z.string().transform(lerMoeda).refine((v) => v !== null && Number.isFinite(v) && v > 0, "Informe o valor da venda. Ex.: 12.000,00"),
  sdr_id: uuidOpc,
  operacao: z.string().trim().min(1, "Escolha a operação para quem foi a venda.").max(120, "Nome da operação muito longo.").refine((v) => v !== "__outra", "Digite o nome da operação."),
  observacoes: z.string().trim().max(1000, "Observação muito longa.").optional().transform((v) => (v ? v : null)),
});

/**
 * Registra uma venda direto: cria a reunião já realizada, com resultado "venda" e o valor.
 * Assim a venda entra no faturamento, na meta, no ranking e nos relatórios.
 */
export async function registrarVenda(_: EstadoVenda, form: FormData): Promise<EstadoVenda> {
  const { supabase, perfil } = await exigirPerfil();
  const chaves = ["closer_id", "lead_nome", "empresa", "data", "valor", "sdr_id", "operacao", "observacoes"];
  const bruto = Object.fromEntries(chaves.map((k) => [k, (form.get(k) as string | null) ?? undefined]));
  const campos = Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, v ?? ""])) as Record<string, string>;
  const p = vendaSchema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message, campos };
  const d = p.data;
  if (!ehLider(perfil) && d.closer_id !== perfil.id) return { erro: "Você só registra as próprias vendas.", campos };
  if (d.data > somarDias(hojeISO(), 0)) return { erro: "A data da venda não pode ser no futuro.", campos };

  const { error } = await supabase.from("reunioes").insert({
    lead_nome: d.lead_nome,
    empresa: d.empresa,
    closer_id: d.closer_id,
    sdr_id: d.sdr_id,
    operacao: d.operacao.replace(/\s+/g, " "),
    agendada_em: d.data,
    data_hora: timestampBR(d.data, "12:00"),
    status: "realizada",
    resultado: "venda",
    proposta_enviada: true,
    valor: d.valor,
    observacoes: d.observacoes ? `Venda registrada direto. ${d.observacoes}` : "Venda registrada direto.",
  });
  if (error) return { erro: mensagemErro(error), campos };
  revalidatePath("/vendas");
  revalidatePath("/reunioes");
  revalidatePath("/performance");
  revalidatePath("/");
  const mes = d.data.slice(0, 7);
  redirect(`/vendas?periodo=mes&data=${mes}-01&pessoa=${d.closer_id}&registrada=1`);
}

/** Exclui uma venda (gestor e supervisor). Sai do faturamento, das metas, dos gráficos e dos relatórios. */
export async function excluirVenda(id: string): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!ehLider(perfil)) return { erro: "Só gestor e supervisor excluem vendas." };
  if (!ehUUID(id)) return { erro: "Venda inválida." };
  const { data, error } = await supabase.from("reunioes").delete().eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você não pode excluir esta venda." };
  revalidatePath("/vendas");
  revalidatePath("/performance");
  revalidatePath("/relatorios");
  revalidatePath("/");
  return {};
}
