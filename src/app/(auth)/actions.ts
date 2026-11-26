"use server";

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

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
