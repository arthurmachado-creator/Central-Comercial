import Link from "next/link";
import { exigirGestor } from "@/lib/sessao";
import { Cabecalho } from "@/components/cabecalho";
import { Aviso } from "@/components/aviso";
import type { Ritual } from "@/lib/rotina";
import { FormRitual } from "./form-ritual";

export const metadata = { title: "Editar rotina" };

export default async function ConfigurarRotinaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await exigirGestor();
  const sp = await searchParams;
  const { data } = await supabase.from("rituais").select("*").order("dia_semana").order("hora");
  const rituais = (data ?? []) as Ritual[];
  return (
    <>
      <Cabecalho
        titulo="Editar rotina"
        descricao="Encontros fixos da semana. Cada um vira um card na Rotina do time, com a sua lista de presença."
        acoes={<Link href="/rotina" className="botao-secundario">Ver rotina</Link>}
      />
      {sp.excluido && <div className="mb-4"><Aviso tipo="sucesso">Encontro excluído.</Aviso></div>}
      <div className="flex flex-col gap-3">
        {rituais.map((r) => <FormRitual key={r.id} ritual={r} />)}
      </div>
      <h2 className="mb-3 mt-8 font-display text-xl uppercase tracking-wide">Novo encontro</h2>
      <FormRitual />
    </>
  );
}
