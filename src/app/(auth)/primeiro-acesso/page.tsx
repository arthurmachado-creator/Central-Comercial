import Link from "next/link";
import FormPrimeiroAcesso from "./form";

export const metadata = { title: "Primeiro acesso" };

export default function PrimeiroAcessoPage() {
  return (
    <>
      <h2 className="text-lg font-bold">Primeiro acesso</h2>
      <p className="mb-5 text-sm text-slate-500">
        Crie sua senha com o e-mail que o gestor cadastrou. Se o sistema ainda não tem nenhum usuário, quem se
        cadastrar primeiro vira o gestor.
      </p>
      <FormPrimeiroAcesso />
      <p className="mt-5 text-center text-sm text-slate-500">
        Já tem senha?{" "}
        <Link href="/login" className="font-semibold text-marca-600 hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}
