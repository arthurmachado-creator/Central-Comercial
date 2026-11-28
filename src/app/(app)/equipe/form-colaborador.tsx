"use client";

import { useActionState, useState } from "react";
import { salvarColaborador, type EstadoForm } from "./actions";
import { Aviso } from "@/components/aviso";
import { CampoOperacoes, type Papeis } from "@/components/campo-operacoes";
import { NIVEIS, ROTULO_FUNCAO, ROTULO_NIVEL, ehVendedor, FUNCOES_CADASTRO } from "@/lib/rotulos";

export type ValoresColaborador = {
  id?: string;
  nome_completo?: string;
  email?: string | null;
  telefone?: string | null;
  cargo?: string | null;
  funcao?: string;
  nivel_acesso?: string;
  data_admissao?: string | null;
  equipe_id?: string | null;
  supervisor_id?: string | null;
  ativo?: boolean;
  admin_sistema?: boolean;
  operacao?: string | null;
  operacoes?: string[] | null;
  papeis_operacao?: Record<string, "sdr" | "closer"> | null;
  meta_vendas?: number | null;
};

export function FormColaborador({
  valores,
  equipes,
  supervisores,
  podeDefinirAdmin = false,
  operacoes = [],
}: {
  valores?: ValoresColaborador;
  equipes: { id: string; nome: string }[];
  supervisores: { id: string; nome_completo: string }[];
  podeDefinirAdmin?: boolean;
  operacoes?: string[];
}) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarColaborador, undefined);
  const v = { ...valores, ...(estado?.campos ?? {}) } as Record<string, string | boolean | null | undefined>;
  const s = (k: string) => (v[k] == null ? "" : String(v[k]));
  const novo = !valores?.id;
  const [nivel, setNivel] = useState(s("nivel_acesso") || "colaborador");
  // E-mail só para quem faz login (gestor e supervisor), ou se a pessoa já tem um cadastrado
  const mostrarEmail = nivel !== "colaborador" || Boolean(valores?.email);
  const [funcao, setFuncao] = useState(s("funcao") || "sdr");
  const vende = ehVendedor(funcao);
  // Papel em cada operação: com operações marcadas, a função segue os papéis (SDR, Closer ou SDR/Closer)
  const papeisIniciais: Papeis = (() => {
    if (estado?.campos?.papeis_operacao) { try { return JSON.parse(estado.campos.papeis_operacao); } catch { return {}; } }
    return (valores?.papeis_operacao ?? {}) as Papeis;
  })();
  const funcaoDosPapeis = (p: Papeis) => {
    const vs = Object.values(p);
    if (!vs.length) return null;
    return vs.includes("sdr") && vs.includes("closer") ? "sdr_closer" : vs.includes("sdr") ? "sdr" : "closer";
  };
  const funcaoEditavelPorPapel = (FUNCOES_CADASTRO as readonly string[]).includes(funcao) || funcao === "vendedor";
  const [porPapel, setPorPapel] = useState(() => funcaoEditavelPorPapel && funcaoDosPapeis(papeisIniciais) !== null);

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate key={estado?.ok ?? "form"}>
      {valores?.id && <input type="hidden" name="id" value={valores.id} />}
      <div className="sm:col-span-2">
        <label htmlFor="nome_completo" className="rotulo">Nome completo *</label>
        <input id="nome_completo" name="nome_completo" defaultValue={s("nome_completo")} required minLength={3} maxLength={120} className="campo" />
      </div>
      <div className="sm:col-span-2">
        <CampoOperacoes
          iniciais={estado?.campos ? (estado.campos.operacoes ? estado.campos.operacoes.split("\n") : []) : valores?.operacoes?.length ? valores.operacoes : valores?.operacao ? [valores.operacao] : []}
          sugestoes={operacoes}
          papeisIniciais={papeisIniciais}
          papelPadrao={funcao === "closer" || funcao === "vendedor" ? "closer" : "sdr"}
          aoMudarPapeis={(p) => {
            const f = funcaoDosPapeis(p);
            if (!funcaoEditavelPorPapel) return;
            setPorPapel(f !== null);
            if (f) setFuncao(f);
          }}
        />
      </div>
      <div>
        <label htmlFor="funcao" className="rotulo">Função *</label>
        {porPapel && <input type="hidden" name="funcao" value={funcao} />}
        <select id="funcao" name={porPapel ? undefined : "funcao"} value={funcao} onChange={(e) => setFuncao(e.target.value)} disabled={porPapel} className="campo disabled:opacity-70">
          {FUNCOES_CADASTRO.map((f) => (
            <option key={f} value={f}>{ROTULO_FUNCAO[f]}</option>
          ))}
          {/* Quem já tem uma função antiga (vendedor, supervisor, gestor) continua com ela */}
          {valores?.funcao && !(FUNCOES_CADASTRO as readonly string[]).includes(valores.funcao) && (
            <option value={valores.funcao}>{ROTULO_FUNCAO[valores.funcao as keyof typeof ROTULO_FUNCAO] ?? valores.funcao} (atual)</option>
          )}
        </select>
      </div>
      {vende && (
        <div className="sm:col-span-2">
          <label htmlFor="meta_vendas" className="rotulo">Meta de vendas por mês (R$)</label>
          <input
            id="meta_vendas"
            name="meta_vendas"
            inputMode="decimal"
            defaultValue={valores?.meta_vendas ? String(valores.meta_vendas).replace(".", ",") : ""}
            className="campo"
            placeholder="Ex.: 50.000,00"
          />
          <p className="mt-1 text-xs text-slate-500">Vira a meta individual de faturamento da pessoa. Aparece em Vendas ao selecionar o vendedor.</p>
        </div>
      )}
      <div>
        <label htmlFor="cargo" className="rotulo">Cargo</label>
        <input id="cargo" name="cargo" defaultValue={s("cargo")} className="campo" placeholder="Ex.: SDR Pleno" maxLength={80} />
      </div>
      <div>
        <label htmlFor="nivel_acesso" className="rotulo">Nível de acesso *</label>
        <select id="nivel_acesso" name="nivel_acesso" value={nivel} onChange={(e) => setNivel(e.target.value)} className="campo">
          {NIVEIS.map((n) => (
            <option key={n} value={n}>{ROTULO_NIVEL[n]}</option>
          ))}
        </select>
      </div>
      {mostrarEmail && (
        <div className="sm:col-span-2">
          <label htmlFor="email" className="rotulo">E-mail de acesso{nivel !== "colaborador" ? " *" : ""}</label>
          <input id="email" name="email" type="email" defaultValue={s("email")} className="campo" placeholder="nome@empresa.com.br" />
          <p className="mt-1 text-xs text-slate-500">Gestores e supervisores entram no sistema com este e-mail: a pessoa cria a senha em “Primeiro acesso”.</p>
        </div>
      )}
      <div>
        <label htmlFor="data_admissao" className="rotulo">Data de admissão</label>
        <input id="data_admissao" name="data_admissao" type="date" defaultValue={s("data_admissao")} className="campo" />
      </div>
      <div>
        <label htmlFor="equipe_id" className="rotulo">Equipe</label>
        <select id="equipe_id" name="equipe_id" defaultValue={s("equipe_id")} className="campo">
          <option value="">Sem equipe</option>
          {equipes.map((e) => (
            <option key={e.id} value={e.id}>{e.nome}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="supervisor_id" className="rotulo">Supervisor responsável</label>
        <select id="supervisor_id" name="supervisor_id" defaultValue={s("supervisor_id")} className="campo">
          <option value="">Nenhum</option>
          {supervisores
            .filter((x) => x.id !== valores?.id)
            .map((x) => (
              <option key={x.id} value={x.id}>{x.nome_completo}</option>
            ))}
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input type="checkbox" name="ativo" defaultChecked={novo ? true : v.ativo === true || v.ativo === "on"} className="h-4 w-4 accent-marca-600" />
        Colaborador ativo
      </label>
      {podeDefinirAdmin && (
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="hidden" name="admin_presente" value="1" />
          <input type="checkbox" name="admin_sistema" defaultChecked={valores?.admin_sistema ?? false} className="mt-0.5 h-4 w-4 accent-marca-600" />
          <span>
            <span className="font-medium">Administrador do sistema</span>
            <span className="block text-xs text-slate-500">Pode editar os ritos da Gestão Semanal e definir outros administradores.</span>
          </span>
        </label>
      )}
      <p className="text-xs text-slate-500 sm:col-span-2">
        A meta individual é definida em Metas (menu Metas e performance → Configurar metas). Sem meta individual, valem as metas da equipe e da função.
      </p>
      {estado?.erro && <div className="sm:col-span-2"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
      {estado?.ok && <div className="sm:col-span-2"><Aviso tipo="sucesso">{estado.ok}</Aviso></div>}
      <div className="sm:col-span-2">
        <button type="submit" className="botao-primario" disabled={pendente}>
          {pendente ? "Salvando…" : novo ? "Cadastrar colaborador" : "Salvar alterações"}
        </button>
      </div>
    </form>
  );
}
