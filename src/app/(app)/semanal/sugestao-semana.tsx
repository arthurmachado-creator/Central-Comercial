"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { gerarSugestaoSemana } from "./sugestao-actions";
import type { Sugestao } from "@/lib/sugestao-semana";

export type SugestaoGuardada = { conteudo: Sugestao; geradoEm: string; autor: string | null } | null;

const COR: Record<string, string> = { alta: "selo-vermelho", media: "selo-amarelo", baixa: "selo-cinza" };
const ROT: Record<string, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

/**
 * Sexta-feira: resumo das dailys de segunda a quinta, com onde o time teve mais dificuldade e o que fazer.
 * Na sexta (ou depois), quem gere a equipe vê a sugestão ser gerada sozinha na primeira vez que abre.
 */
export function SugestaoSemana({
  equipeId, semana, inicial, podeGerar, liberada,
}: { equipeId: string; semana: string; inicial: SugestaoGuardada; podeGerar: boolean; liberada: boolean }) {
  const [sug, setSug] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const tentou = useRef(false);

  const gerar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await gerarSugestaoSemana(equipeId, semana);
      if (r.ok) setSug({ conteudo: r.conteudo, geradoEm: r.geradoEm, autor: null });
      else setErro(r.erro);
    });

  // Automático: na sexta, se ainda não há sugestão, gera ao abrir
  useEffect(() => {
    if (!sug && podeGerar && liberada && !tentou.current) {
      tentou.current = true;
      gerar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quando = sug ? new Date(sug.geradoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <section className="cartao mt-4 border-marca-600 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl uppercase tracking-wide">Sugestão da semana</h3>
          <p className="text-xs text-slate-500">
            Feita pela IA a partir das dailys, ritos, presença, treinamentos e números de segunda a quinta.
            {sug ? ` Gerada ${quando}${sug.autor ? ` por ${sug.autor}` : ""}.` : ""}
          </p>
        </div>
        {podeGerar && (sug || !liberada || erro) && (
          <button type="button" onClick={gerar} disabled={pendente} className="botao-secundario">
            {pendente ? "Gerando…" : sug ? "Gerar de novo" : erro ? "Tentar de novo" : "Gerar agora"}
          </button>
        )}
      </div>

      {pendente && !sug && (
        <p className="mt-4 animate-pulse text-sm text-slate-500">Lendo as dailys da semana e montando a sugestão… leva até um minuto.</p>
      )}
      {erro && <p role="alert" className="mt-3 text-sm text-red-600">{erro}</p>}

      {!sug && !pendente && !erro && (
        <p className="mt-4 text-sm text-slate-500">
          {liberada
            ? podeGerar ? "Ainda não gerada." : "O gestor da equipe ainda não gerou a sugestão desta semana."
            : "Fica pronta na sexta, com tudo o que foi registrado até quinta."}
        </p>
      )}

      {sug && (
        <div className={`mt-4 space-y-5 ${pendente ? "opacity-50" : ""}`}>
          <p className="text-sm leading-relaxed text-slate-700">{sug.conteudo.resumo}</p>
          {!sug.conteudo.dados_suficientes && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              Poucas dailys registradas nesta semana: a análise ficou limitada. Registre os ritos para a próxima sair mais certeira.
            </p>
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h4 className="rotulo">Onde o time teve mais dificuldade</h4>
              <ol className="space-y-3">
                {sug.conteudo.dificuldades.map((d, i) => (
                  <li key={i} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{i + 1}. {d.tema}</p>
                      <span className={COR[d.intensidade]}>{ROT[d.intensidade]}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{d.evidencia}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h4 className="rotulo">Como melhorar</h4>
              <ol className="space-y-3">
                {sug.conteudo.sugestoes.map((s, i) => (
                  <li key={i} className="rounded-lg border border-marca-600/50 p-3">
                    <p className="text-sm font-bold">{s.acao}</p>
                    <p className="mt-1 text-xs text-slate-600">{s.como}</p>
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-marca-600">{s.quando}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="rotulo">O que funcionou</p>
              <p className="text-sm text-slate-700">{sug.conteudo.ponto_positivo}</p>
            </div>
            <div className="rounded-lg bg-marca-600 p-3 text-tinta">
              <p className="text-xs font-bold uppercase tracking-wide">Foco da próxima semana</p>
              <p className="text-sm font-semibold">{sug.conteudo.foco_proxima_semana}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
