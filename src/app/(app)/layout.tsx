import { MenuLateral, type ItemMenu } from "@/components/menu-lateral";
import { exigirPerfil } from "@/lib/sessao";
import { ROTULO_NIVEL_CURTO } from "@/lib/rotulos";
import { sair } from "@/app/(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { perfil } = await exigirPerfil();

  const itens: ItemMenu[] = [
    { href: "/", rotulo: perfil.nivel_acesso === "colaborador" ? "Meu painel" : "Painel do gestor", icone: "painel" },
    { href: "/rotina", rotulo: "Rotina do time", icone: "rotina" },
  ];
  const f = perfil.funcao;
  if (perfil.nivel_acesso === "colaborador") {
    if (f === "sdr" || f === "vendedor") itens.push({ href: "/prospeccao", rotulo: "Minha prospecção", icone: "prospeccao" });
    itens.push({ href: "/reunioes", rotulo: "Reuniões", icone: "reunioes" });
    if (f === "sdr") itens.push({ href: "/sdr", rotulo: "Meus números", icone: "sdr" });
    if (f === "closer" || f === "vendedor") itens.push({ href: "/vendas", rotulo: "Minhas vendas", icone: "vendas" });
    itens.push({ href: "/performance", rotulo: "Minhas metas", icone: "metas" });
    itens.push({ href: "/semanal", rotulo: "Semana da equipe", icone: "semanal" });
    itens.push({ href: "/lideranca", rotulo: "Meu desenvolvimento", icone: "lideranca" });
    itens.push({ href: "/presenca/relatorio", rotulo: "Minha presença", icone: "presenca" });
    itens.push({ href: "/treinamentos", rotulo: "Treinamentos", icone: "treinamento" });
    itens.push({ href: `/equipe/${perfil.id}`, rotulo: "Meu cadastro", icone: "equipe" });
  } else {
    itens.push({ href: "/semanal", rotulo: "Gestão Semanal", icone: "semanal" });
    itens.push({ href: "/alertas", rotulo: "Alertas", icone: "alertas" });
    itens.push({ href: "/performance", rotulo: "Metas e performance", icone: "metas" });
    itens.push({ href: "/prospeccao", rotulo: "Prospecção", icone: "prospeccao" });
    itens.push({ href: "/reunioes", rotulo: "Reuniões", icone: "reunioes" });
    itens.push({ href: "/sdr", rotulo: "Painel dos SDRs", icone: "sdr" });
    itens.push({ href: "/vendas", rotulo: "Vendas", icone: "vendas" });
    itens.push({ href: "/relatorios", rotulo: "Relatórios", icone: "relatorios" });
    itens.push({ href: "/presenca", rotulo: "Presença", icone: "presenca" });
    itens.push({ href: "/treinamentos", rotulo: "Treinamentos", icone: "treinamento" });
    itens.push({ href: "/equipe", rotulo: "Colaboradores", icone: "equipe" });
    itens.push({ href: "/equipes", rotulo: "Equipes", icone: "grupos" });
    if (perfil.nivel_acesso === "gestor") itens.push({ href: "/cadastros", rotulo: "Cadastros", icone: "cadastros" });
  }

  return (
    <div className="min-h-screen">
      <MenuLateral itens={itens} nome={perfil.nome_completo} nivel={ROTULO_NIVEL_CURTO[perfil.nivel_acesso]} sair={sair} />
      <div className="lg:pl-64">
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
