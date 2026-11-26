import { sair } from "@/app/(auth)/actions";

export const metadata = { title: "Sem acesso" };

export default function SemAcessoPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="cartao max-w-md p-8 text-center">
        <h1 className="text-lg font-bold">Seu acesso não está ativo</h1>
        <p className="mt-2 text-sm text-slate-600">
          Seu login existe, mas não está ligado a um colaborador ativo. Peça ao gestor para reativar seu cadastro na
          aba Equipe.
        </p>
        <form action={sair} className="mt-6">
          <button className="botao-secundario">Sair</button>
        </form>
      </div>
    </main>
  );
}
