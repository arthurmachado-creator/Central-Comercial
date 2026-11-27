import FormNovaSenha from "./form";

export const metadata = { title: "Nova senha" };

export default function NovaSenhaPage() {
  return (
    <>
      <h2 className="text-lg font-bold">Criar senha nova</h2>
      <p className="mb-5 text-sm text-slate-500">Escolha uma senha com pelo menos 8 caracteres, misturando letras e números.</p>
      <FormNovaSenha />
    </>
  );
}
