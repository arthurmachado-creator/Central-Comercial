"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type EstadoAuth = { erro?: string; aviso?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
});

export async function entrar(_: EstadoAuth, form: FormData): Promise<EstadoAuth> {
  const dados = loginSchema.safeParse({ email: form.get("email"), senha: form.get("senha") });
  if (!dados.success) return { erro: dados.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) {
    console.error("[login] erro do Supabase:", error.status, error.code, error.message);
    if (error.code === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed")) return { erro: "Confirme seu e-mail pelo link que enviamos antes de entrar." };
    return { erro: "E-mail ou senha incorretos." };
  }
  redirect("/");
}

const cadastroSchema = z
  .object({
    nome: z.string().trim().min(3, "Informe seu nome completo.").max(120),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
    senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As senhas não conferem.", path: ["confirmacao"] });

export async function criarAcesso(_: EstadoAuth, form: FormData): Promise<EstadoAuth> {
  const dados = cadastroSchema.safeParse({
    nome: form.get("nome"),
    email: form.get("email"),
    senha: form.get("senha"),
    confirmacao: form.get("confirmacao"),
  });
  if (!dados.success) return { erro: dados.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: dados.data.email,
    password: dados.data.senha,
    options: { data: { nome_completo: dados.data.nome } },
  });
  if (error) {
    console.error("[primeiro-acesso] erro do Supabase:", error.status, error.code, error.message);
    const m = error.message.toLowerCase();
    if (error.code === "email_address_invalid" || m.includes("invalid") && m.includes("email"))
      return { erro: "O Supabase recusou este e-mail. Use um endereço real (e-mails de teste como @teste.com são bloqueados)." };
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || m.includes("rate limit"))
      return { erro: "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo." };
    if (error.code === "signup_disabled" || m.includes("signups not allowed"))
      return { erro: "O cadastro de novos usuários está desligado no Supabase (Authentication > Sign In / Providers > Allow new users to sign up)." };
    if (error.code === "weak_password")
      return { erro: "Senha fraca. Use pelo menos 8 caracteres misturando letras e números." };
    if (m.includes("database error") || m.includes("cadastro_nao_autorizado"))
      return { erro: "Este e-mail não foi cadastrado pelo gestor. Peça para ele incluir você na aba Equipe." };
    if (error.code === "user_already_exists" || m.includes("already registered")) return { erro: "Este e-mail já tem acesso. Use a tela de login." };
    if (m.includes("password")) return { erro: "Senha fraca. Use pelo menos 8 caracteres com letras e números." };
    return { erro: "Não foi possível criar o acesso. Tente de novo." };
  }
  if (!data.session) return { aviso: "Acesso criado. Confirme pelo link enviado ao seu e-mail e depois entre." };
  redirect("/");
}

/** Endereço do site (local ou publicado), para montar o link do e-mail */
async function origemDoSite(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}

const emailSchema = z.object({ email: z.string().trim().toLowerCase().email("Informe um e-mail válido.") });

export async function pedirRedefinicao(_: EstadoAuth, form: FormData): Promise<EstadoAuth> {
  const dados = emailSchema.safeParse({ email: form.get("email") });
  if (!dados.success) return { erro: dados.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(dados.data.email, {
    redirectTo: `${await origemDoSite()}/auth/confirmar?proximo=/nova-senha`,
  });
  if (error) {
    console.error("[esqueci-senha] erro do Supabase:", error.status, error.code, error.message);
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || error.message.toLowerCase().includes("rate limit"))
      return { erro: "Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo." };
  }
  // Mesma resposta exista ou não a conta: não revela quais e-mails têm acesso
  return { aviso: "Se este e-mail tiver acesso ao sistema, você vai receber um link para criar uma senha nova. Confira também o spam." };
}

const novaSenhaSchema = z
  .object({
    senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72, "Senha muito longa (máximo 72 caracteres)."),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As senhas não conferem.", path: ["confirmacao"] });

export async function definirNovaSenha(_: EstadoAuth, form: FormData): Promise<EstadoAuth> {
  const dados = novaSenhaSchema.safeParse({ senha: form.get("senha"), confirmacao: form.get("confirmacao") });
  if (!dados.success) return { erro: dados.error.issues[0].message };

  const supabase = await createClient();
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) return { erro: "O link expirou. Peça um novo em “Esqueci minha senha”." };

  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error) {
    console.error("[nova-senha] erro do Supabase:", error.status, error.code, error.message);
    if (error.code === "same_password") return { erro: "A senha nova precisa ser diferente da atual." };
    if (error.code === "weak_password") return { erro: "Senha fraca. Use pelo menos 8 caracteres misturando letras e números." };
    if (error.code === "reauthentication_needed") return { erro: "Por segurança, saia e entre de novo antes de trocar a senha, ou use “Esqueci minha senha”." };
    return { erro: "Não foi possível salvar a senha nova. Tente de novo." };
  }
  redirect("/?senha=alterada");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
