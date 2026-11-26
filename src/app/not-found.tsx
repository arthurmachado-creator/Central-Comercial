import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-marca-600">Grupo Silva</p>
        <h1 className="mt-2 font-display text-5xl uppercase text-slate-900">Página não encontrada</h1>
        <p className="mt-3 text-sm text-slate-500">O endereço não existe ou você não tem acesso a este registro.</p>
        <Link href="/" className="botao-primario mt-6">Voltar ao painel</Link>
      </div>
    </main>
  );
}
