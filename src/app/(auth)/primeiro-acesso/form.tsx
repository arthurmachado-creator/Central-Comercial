"use client";

import { useActionState } from "react";
import { criarAcesso } from "../actions";
import { Aviso } from "@/components/aviso";

export default function FormPrimeiroAcesso() {
  const [estado, acao, pendente] = useActionState(criarAcesso, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <div>
        <label htmlFor="nome" className="rotulo">Nome completo</label>
        <input id="nome" name="nome" autoComplete="name" required className="campo" />
      </div>
      <div>
        <label htmlFor="email" className="rotulo">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="campo" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="senha" className="rotulo">Senha</label>
          <input id="senha" name="senha" type="password" autoComplete="new-password" minLength={8} required className="campo" />
        </div>
        <div>
          <label htmlFor="confirmacao" className="rotulo">Repita a senha</label>
          <input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required className="campo" />
        </div>
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {estado?.aviso && <Aviso tipo="sucesso">{estado.aviso}</Aviso>}
      <button type="submit" className="botao-primario" disabled={pendente}>
        {pendente ? "Criando…" : "Criar meu acesso"}
      </button>
    </form>
  );
}
