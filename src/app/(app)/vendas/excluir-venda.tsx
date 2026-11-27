"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { excluirVenda } from "./actions";

/** Botão de excluir venda, com confirmação. `depois` = para onde ir ao terminar (senão só atualiza a tela). */
export function ExcluirVenda({ id, depois, grande = false }: { id: string; depois?: string; grande?: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();
  const executar = () =>
    iniciar(async () => {
      const r = await excluirVenda(id);
      if (r.erro) return setErro(r.erro);
      if (depois) router.push(depois);
      else router.refresh();
    });
  if (!confirmar)
    return (
      <button type="button" onClick={() => setConfirmar(true)} className={grande ? "botao-perigo" : "text-xs font-semibold text-slate-500 hover:text-red-600"}>
        Excluir{grande ? " venda" : ""}
      </button>
    );
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2">
      {grande && <span className="text-sm text-slate-600">A venda sai do faturamento, das metas e dos relatórios. Não dá para desfazer.</span>}
      <button type="button" disabled={pendente} onClick={executar} className={grande ? "botao bg-red-500 text-tinta hover:bg-red-400" : "rounded bg-red-500 px-2 py-0.5 text-xs font-bold text-tinta hover:bg-red-400"}>
        {pendente ? "Excluindo…" : "Confirmar"}
      </button>
      <button type="button" onClick={() => { setConfirmar(false); setErro(null); }} className={grande ? "botao-secundario" : "text-xs text-slate-500 hover:underline"}>Cancelar</button>
      {erro && <span role="alert" className="text-xs text-red-600">{erro}</span>}
    </span>
  );
}
