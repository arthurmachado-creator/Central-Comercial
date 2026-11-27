"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type ItemMenu = { href: string; rotulo: string; icone: string };

const ICONES: Record<string, React.ReactNode> = {
  painel: <path d="M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z" />,
  rotina: <path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm-2 7h3v4H5V9Zm5 0h4v4h-4V9Zm6 0h3v4h-3V9ZM5 15h3v5H5v-5Zm5 0h4v5h-4v-5Zm6 0h3v5h-3v-5Z" />,
  equipe: <path d="M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-8 1a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm8 1c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4Zm-8 0c-.3 0-.7 0-1.1.1A4.6 4.6 0 0 1 9 17v3H1v-3c0-2.3 4.7-4 7-4Z" />,
  grupos: <path d="M4 5h16v4H4V5Zm0 6h7v8H4v-8Zm9 0h7v8h-7v-8Z" />,
  presenca: <path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 16H5V9h14v11Zm-8.5-2.5-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4-6 6Z" />,
  treinamento: <path d="M12 3 1 9l11 6 9-4.9V17h2V9L12 3Zm-7 9.2v4L12 20l7-3.8v-4L12 16l-7-3.8Z" />,
  prospeccao: <path d="M20 15.5c-1.2 0-2.5-.2-3.6-.6a1 1 0 0 0-1 .2l-2.2 2.2a15 15 0 0 1-6.5-6.5l2.2-2.2a1 1 0 0 0 .2-1A11.4 11.4 0 0 1 8.5 4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1 17 17 0 0 0 17 17 1 1 0 0 0 1-1v-3.5a1 1 0 0 0-1-1Z" />,
  reunioes: <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.2 14.2L11 13V7h1.5v5.2l4.5 2.7-.8 1.3Z" />,
  sdr: <path d="M5 9.2h3V19H5V9.2ZM10.6 5h2.8v14h-2.8V5Zm5.6 8H19v6h-2.8v-6Z" />,
  vendas: <path d="M11.8 10.9c-2.3-.6-3-1.2-3-2.1 0-1.1 1-1.9 2.7-1.9 1.8 0 2.4.8 2.5 2.1h2.2c-.1-1.7-1.1-3.3-3.2-3.8V3h-3v2.2c-1.9.4-3.5 1.7-3.5 3.6 0 2.3 1.9 3.5 4.7 4.1 2.5.6 3 1.5 3 2.4 0 .7-.5 1.8-2.7 1.8-2.1 0-2.9-.9-3-2.1H5.3c.1 2.2 1.8 3.5 3.7 3.9V21h3v-2.2c1.9-.4 3.5-1.5 3.5-3.6 0-2.9-2.5-3.9-4.7-4.3Z" />,
  alertas: <path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" />,
  metas: <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8Zm0-14a6 6 0 1 0 6 6 6 6 0 0 0-6-6Zm0 10a4 4 0 1 1 4-4 4 4 0 0 1-4 4Zm0-6a2 2 0 1 0 2 2 2 2 0 0 0-2-2Z" />,
  lideranca: <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Zm0 2c-3.3 0-10 1.7-10 5v3h12.5a6.5 6.5 0 0 1 2.7-7.3A17 17 0 0 0 12 14Zm7.7 1.3-1.4-1.4-2.8 2.8-1.1-1.1-1.4 1.4 2.5 2.5 4.2-4.2Z" />,
  semanal: <path d="M19 3h-1V1h-2v2H8V1H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V8h14v11ZM7 10h2v2H7v-2Zm4 0h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-8 4h2v2H7v-2Zm4 0h2v2h-2v-2Z" />,
  relatorios: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm-1 7V3.5L18.5 9H13Zm-5 9v-5h2v5H8Zm3 0v-8h2v8h-2Zm3 0v-3h2v3h-2Z" />,
  kanban: <path d="M3 3h5v18H3V3Zm6.5 0h5v12h-5V3ZM16 3h5v8h-5V3Z" />,
  cadastros: <path d="M3 5h2v2H3V5Zm4 0h14v2H7V5ZM3 11h2v2H3v-2Zm4 0h14v2H7v-2Zm-4 6h2v2H3v-2Zm4 0h14v2H7v-2Z" />,
};

export function MenuLateral({ itens, nome, nivel, sair }: { itens: ItemMenu[]; nome: string; nivel: string; sair: () => Promise<void> }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(href + "/"));

  const conteudo = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-5 pb-6 pt-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-marca-600">Grupo Silva</p>
        <p className="font-display text-2xl uppercase leading-tight tracking-wide text-slate-900">Central Comercial</p>
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-3 [scrollbar-color:theme(colors.slate.300)_transparent] [scrollbar-width:thin]" aria-label="Menu principal">
        {itens.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            onClick={() => setAberto(false)}
            aria-current={ativo(i.href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
              ativo(i.href) ? "bg-marca-600 text-tinta" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-current" aria-hidden="true">
              {ICONES[i.icone]}
            </svg>
            {i.rotulo}
          </Link>
        ))}
      </nav>
      <div className="shrink-0 border-t border-slate-200 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="truncate text-sm font-semibold text-slate-900">{nome}</p>
        <p className="text-xs text-marca-600">{nivel}</p>
        <form action={sair} className="mt-3 flex items-center gap-4">
          <Link href="/nova-senha" onClick={() => setAberto(false)} className="text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline">Trocar senha</Link>
          <button className="text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline">Sair</button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-black px-4 py-3 lg:hidden">
        <span className="font-display text-lg uppercase tracking-wide text-slate-900">Central <span className="text-marca-600">Comercial</span></span>
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-controls="menu-movel"
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900"
        >
          {aberto ? "Fechar" : "Menu"}
        </button>
      </header>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-black/70" onClick={() => setAberto(false)} />
          <aside id="menu-movel" className="relative h-[100dvh] w-72 max-w-[85vw] border-r border-slate-200 bg-black">{conteudo}</aside>
        </div>
      )}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-black lg:block">{conteudo}</aside>
    </>
  );
}
