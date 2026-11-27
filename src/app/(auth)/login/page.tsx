import Link from "next/link";
import FormLogin from "./form";

export const metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <>
      <h2 className="text-lg font-bold">Entrar</h2>
      <p className="mb-5 text-sm text-slate-500">Use o e-mail cadastrado pelo seu gestor.</p>
      <FormLogin />
      <p className="mt-3 text-right text-sm">
        <Link href="/esqueci-senha" className="font-semibold text-slate-500 hover:text-marca-600 hover:underline">
          Esqueci minha senha
        </Link>
      </p>
      <p className="mt-5 text-center text-sm text-slate-500">
        Primeira vez aqui?{" "}
        <Link href="/primeiro-acesso" className="font-semibold text-marca-600 hover:underline">
          Criar minha senha
        </Link>
      </p>
    </>
  );
}
