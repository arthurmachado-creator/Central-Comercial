"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirGestor } from "@/lib/sessao";
import { FUNCOES, NIVEIS, ehVendedor } from "@/lib/rotulos";
import { lerMoeda, mensagemErro } from "@/lib/formato";
import { semAcento } from "@/lib/pessoas";
import { salvarMetaIndividual } from "@/app/(app)/metas/painel-actions";

export type EstadoForm = { erro?: string; ok?: string; campos?: Record<string, string>; temHistorico?: boolean } | undefined;

const uuidOuNulo = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[0-9a-f-]{36}$/i.test(v), "Seleção inválida.");

const colaboradorSchema = z.object({
  id: uuidOuNulo,
  nome_completo: z.string().trim().min(3, "Informe o nome completo (mínimo 3 letras).").max(120, "Nome muito longo."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "E-mail inválido."),
  cargo: z.string().trim().max(80, "Cargo muito longo.").optional().transform((v) => (v ? v : null)),
  funcao: z.enum(FUNCOES, { error: "Escolha a função." }),
  nivel_acesso: z.enum(NIVEIS, { error: "Escolha o nível de acesso." }),
  data_admissao: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data de admissão inválida."),
  equipe_id: uuidOuNulo,
  supervisor_id: uuidOuNulo,
  ativo: z.string().optional().transform((v) => v === "on"),
});

export async function salvarColaborador(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirGestor();
  const bruto = Object.fromEntries(
    ["id", "nome_completo", "email", "cargo", "funcao", "nivel_acesso", "data_admissao", "equipe_id", "supervisor_id", "ativo"].map((k) => [
      k,
      (form.get(k) as string | null) ?? undefined,
    ]),
  );
  // Várias operações: cada uma chega como um campo "operacoes" (sem repetir)
  const unicas = new Map<string, string>();
  form.getAll("operacoes").map((o) => String(o).trim().replace(/\s+/g, " ")).filter(Boolean).forEach((o) => { if (!unicas.has(semAcento(o))) unicas.set(semAcento(o), o); });
  const operacoes = [...unicas.values()];
  const campos = { ...Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, v ?? ""])), operacoes: operacoes.join("\n") } as Record<string, string>;
  const p = colaboradorSchema.safeParse(bruto);
  if (!p.success) return { erro: p.error.issues[0].message, campos };
  if (operacoes.some((o) => o.length > 120)) return { erro: "Nome de operação muito longo (máximo 120 caracteres).", campos };
  if (operacoes.length > 30) return { erro: "Máximo de 30 operações por pessoa.", campos };

  // Papel em cada operação (SDR ou Closer); só vale para operações da lista
  let papeisBrutos: Record<string, unknown> = {};
  try { papeisBrutos = JSON.parse(String(form.get("papeis_operacao") ?? "{}")) ?? {}; } catch { papeisBrutos = {}; }
  const papeis_operacao: Record<string, "sdr" | "closer"> = {};
  for (const o of operacoes) {
    const chave = Object.keys(papeisBrutos).find((k) => semAcento(k) === semAcento(o));
    const v = chave ? papeisBrutos[chave] : undefined;
    if (v === "sdr" || v === "closer") papeis_operacao[o] = v;
  }
  campos.papeis_operacao = JSON.stringify(papeis_operacao);

  const { id, email, ...resto0 } = p.data;
  // Com papéis marcados, a função segue eles: SDR numa e Closer noutra = SDR/Closer (líderes mantêm a função)
  const vals = Object.values(papeis_operacao);
  const funcaoDosPapeis = !vals.length ? null : vals.includes("sdr") && vals.includes("closer") ? "sdr_closer" : vals.includes("sdr") ? "sdr" : "closer";
  const funcao = funcaoDosPapeis && !["supervisor", "gestor"].includes(resto0.funcao) ? funcaoDosPapeis : resto0.funcao;
  const resto = { ...resto0, funcao, operacoes, operacao: operacoes[0] ?? null, papeis_operacao };
  // O e-mail só vai para o banco quando o campo está na tela (gestor/supervisor ou quem já tem e-mail)
  const base = form.has("email") ? { ...resto, email } : resto;
  // Só o administrador do sistema vê e muda a caixa "Administrador do sistema"
  const dados = perfil.admin_sistema && form.has("admin_presente") ? { ...base, admin_sistema: form.get("admin_sistema") === "on" } : base;
  if ("admin_sistema" in dados && id === perfil.id && !dados.admin_sistema)
    return { erro: "Você não pode tirar o próprio acesso de administrador.", campos };
  if (dados.nivel_acesso !== "colaborador" && !("email" in dados && dados.email))
    return { erro: "Gestores e supervisores precisam de e-mail para entrar no sistema.", campos };
  if (id && dados.supervisor_id === id) return { erro: "A pessoa não pode ser supervisora de si mesma.", campos };
  // Meta mensal de vendas (só para closer e vendedor)
  const metaTexto = String(form.get("meta_vendas") ?? "").trim();
  const vende = ehVendedor(dados.funcao);
  if (vende && metaTexto) {
    const v = lerMoeda(metaTexto);
    if (v === null || !Number.isFinite(v) || v <= 0) return { erro: "Meta de vendas inválida. Use, por exemplo, 50.000,00.", campos };
  }

  if (id) {
    const { error } = await supabase.from("colaboradores").update(dados).eq("id", id);
    if (error) return { erro: mensagemErro(error), campos };
    if (vende && metaTexto) {
      const r = await salvarMetaIndividual(id, "faturamento", metaTexto);
      if (r?.erro) return { erro: `Cadastro salvo, mas a meta não: ${r.erro}`, campos };
    }
    revalidatePath("/equipe");
    revalidatePath(`/equipe/${id}`);
    return { ok: "Alterações salvas." };
  }
  const { data, error } = await supabase.from("colaboradores").insert(dados).select("id").single();
  if (error) return { erro: mensagemErro(error), campos };
  if (vende && metaTexto) await salvarMetaIndividual(data.id, "faturamento", metaTexto);
  revalidatePath("/equipe");
  redirect(`/equipe/${data.id}?criado=1`);
}

/** Envia à pessoa o e-mail com o link para criar uma senha nova (gestor) */
export async function enviarLinkSenha(id: string): Promise<EstadoForm> {
  const { supabase } = await exigirGestor();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { erro: "Colaborador inválido." };
  const { data: c } = await supabase.from("colaboradores").select("email, user_id").eq("id", id).maybeSingle();
  if (!c?.email) return { erro: "Este colaborador não tem e-mail cadastrado." };
  if (!c.user_id) return { erro: "Esta pessoa ainda não criou o acesso. Peça para ela entrar em “Primeiro acesso” com este e-mail." };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const origem = `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  const { error } = await supabase.auth.resetPasswordForEmail(c.email, { redirectTo: `${origem}/auth/confirmar?proximo=/nova-senha` });
  if (error) {
    if ((error.code ?? "").includes("rate_limit") || error.message.toLowerCase().includes("rate limit"))
      return { erro: "Muitos e-mails enviados em pouco tempo. Aguarde alguns minutos e tente de novo." };
    return { erro: "Não foi possível enviar o e-mail. Confira o serviço de e-mail (SMTP) no Supabase." };
  }
  return { ok: `Link enviado para ${c.email}. A pessoa clica nele e cria a senha nova.` };
}

export async function alternarAtivo(id: string, ativo: boolean): Promise<EstadoForm> {
  const { supabase } = await exigirGestor();
  const { error } = await supabase.from("colaboradores").update({ ativo }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/equipe");
  revalidatePath(`/equipe/${id}`);
  return { ok: ativo ? "Colaborador reativado." : "Colaborador inativado. O histórico foi mantido." };
}

/** Exclui só quem não tem histórico. Quem já tem registros deve ser inativado, para não perder indicadores. */
/**
 * Exclui o usuário. Sem histórico, exclui direto. Com histórico, só com apagarHistorico = true
 * (a tela pede para digitar o nome): apaga as vendas/reuniões em que ele é o vendedor e o cadastro;
 * presença, prospecção, metas, treinamentos e registros saem junto (cascata). Onde foi só SDR, a reunião fica sem SDR.
 */
export async function excluirColaborador(id: string, apagarHistorico = false): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirGestor();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { erro: "Colaborador inválido." };
  if (id === perfil.id) return { erro: "Você não pode excluir o próprio cadastro." };

  if (apagarHistorico) {
    const { error: e1 } = await supabase.from("reunioes").delete().eq("closer_id", id);
    if (e1) return { erro: mensagemErro(e1), temHistorico: true };
    const { data, error } = await supabase.from("colaboradores").delete().eq("id", id).select("id");
    if (error) return { erro: mensagemErro(error), temHistorico: true };
    if (!data?.length) return { erro: "Não foi possível excluir este usuário.", temHistorico: true };
    revalidatePath("/equipe");
    revalidatePath("/vendas");
    revalidatePath("/sdr");
    redirect("/equipe?excluido=1");
  }

  const tabelas: [string, string][] = [
    ["presencas", "colaborador_id"],
    ["atividades_diarias", "colaborador_id"],
    ["treinamento_participantes", "colaborador_id"],
    ["registros_lider", "colaborador_id"],
    ["reunioes", "sdr_id"],
    ["reunioes", "closer_id"],
  ];
  for (const [t, c] of tabelas) {
    const { count } = await supabase.from(t).select("*", { count: "exact", head: true }).eq(c, id);
    if ((count ?? 0) > 0) return { erro: "Este colaborador já tem histórico (presença, atividades, vendas ou registros).", temHistorico: true };
  }
  const { error } = await supabase.from("colaboradores").delete().eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/equipe");
  redirect("/equipe?excluido=1");
}
