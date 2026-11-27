import Link from "next/link";
import { Aviso } from "@/components/aviso";
import FormEsqueci from "./form";

export const metadata = { title: "Esqueci minha senha" };

export default async function EsqueciSenhaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <h2 className="text-lg font-bold">Esqueci minha senha</h2>
      <p className="mb-5 text-sm text-slate-500">Informe seu e-mail. Enviaremos um link para você criar uma senha nova.</p>
      {sp.erro === "link" && (
        <div className="mb-4">
          <Aviso tipo="erro">O link expirou ou já foi usado. Peça um novo abaixo e abra o e-mail neste mesmo navegador.</Aviso>
        </div>
      )}
      <FormEsqueci />
      <p className="mt-5 text-center text-sm text-slate-500">
        Lembrou?{" "}
        <Link href="/login" className="font-semibold text-marca-600 hover:underline">
          Voltar para o login
        </Link>
      </p>
    </>
  );
}
