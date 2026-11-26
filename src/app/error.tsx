"use client";

import { useEffect } from "react";

export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-marca-600">Grupo Silva</p>
        <h1 className="mt-2 font-display text-4xl uppercase text-slate-900">Algo deu errado</h1>
        <p className="mt-3 text-sm text-slate-500">
          Não foi possível carregar esta tela. Verifique a internet e tente de novo. Se continuar, avise o gestor
          {error.digest ? ` informando o código ${error.digest}` : ""}.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={reset} className="botao-primario">Tentar de novo</button>
          <a href="/" className="botao-secundario">Ir para o painel</a>
        </div>
      </div>
    </main>
  );
}
