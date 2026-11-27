"use client";

import { useActionState } from "react";
import { definirNovaSenha } from "../actions";
import { Aviso } from "@/components/aviso";

export default function FormNovaSenha() {
  const [estado, acao, pendente] = useActionState(definirNovaSenha, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <div>
        <label htmlFor="senha" className="rotulo">Senha nova</label>
        <input id="senha" name="senha" type="password" autoComplete="new-password" minLength={8} required className="campo" />
      </div>
      <div>
        <label htmlFor="confirmacao" className="rotulo">Repita a senha nova</label>
        <input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required className="campo" />
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      <button type="submit" className="botao-primario" disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar senha nova"}
      </button>
    </form>
  );
}
