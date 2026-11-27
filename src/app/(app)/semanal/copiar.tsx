"use client";

import { useState } from "react";

export function CopiarRelatorio({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState<"ok" | "erro" | null>(null);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("ok");
    } catch {
      setCopiado("erro");
    }
    setTimeout(() => setCopiado(null), 3000);
  }
  return (
    <button type="button" onClick={copiar} className="botao-secundario">
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z" />
      </svg>
      <span aria-live="polite">{copiado === "ok" ? "Relatório copiado" : copiado === "erro" ? "Não foi possível copiar" : "Copiar relatório da semana"}</span>
    </button>
  );
}
