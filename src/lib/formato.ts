const fmtNum = new Intl.NumberFormat("pt-BR");
const fmtMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export const num = (v: unknown) => fmtNum.format(Number(v) || 0);
export const moeda = (v: unknown) => fmtMoeda.format(Number(v) || 0);
export const pct = (v: unknown) => (v === null || v === undefined ? "—" : `${String(v).replace(".", ",")}%`);

export const FUSO = "America/Sao_Paulo";
/** O Brasil não tem horário de verão desde 2019. */
export const OFFSET_BR = "-03:00";

/** Hoje no fuso de Brasília (o servidor pode estar em UTC), formato AAAA-MM-DD */
export function hojeISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Junta data (AAAA-MM-DD) e hora (HH:MM) em um timestamp com fuso de Brasília */
export const timestampBR = (data: string, hora: string) => `${data}T${hora}:00${OFFSET_BR}`;

/** Data AAAA-MM-DD de um timestamp, no fuso de Brasília */
export const dataDoTimestamp = (ts: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));

/** Hora HH:MM de um timestamp, no fuso de Brasília */
export const horaDoTimestamp = (ts: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ts));

export const dataHoraBR = (ts: string) =>
  new Date(ts).toLocaleString("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "R$ 12.000,50" ou "12000.50" → 12000.5 (null se vazio ou inválido) */
export function lerMoeda(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  let s = v.replace(/R\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

export const ehHora =(s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const ehMes = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const ehUUID = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

export function somarDias(iso: string, dias: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + dias);
  return isoLocal(d);
}

export function diasDoMes(mes: string): string[] {
  const [y, m] = mes.split("-").map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}

export const ehDiaUtil = (iso: string) => {
  const g = parseISO(iso).getDay();
  return g !== 0 && g !== 6;
};

export function nomeMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function mesVizinho(mes: string, delta: number): string {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dataBR(s: string | null | undefined): string {
  if (!s) return "—";
  const d = parseISO(s.length > 10 ? dataDoTimestamp(s) : s);
  return d.toLocaleDateString("pt-BR");
}

export const ehDataISO = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export type Periodo = "dia" | "semana" | "mes";

export function intervalo(periodo: Periodo, base: string): { inicio: string; fim: string; rotulo: string } {
  const d = parseISO(base);
  if (periodo === "dia") return { inicio: base, fim: base, rotulo: d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) };
  if (periodo === "semana") {
    const ini = new Date(d);
    ini.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const fim = new Date(ini);
    fim.setDate(ini.getDate() + 6);
    return { inicio: isoLocal(ini), fim: isoLocal(fim), rotulo: `Semana de ${ini.toLocaleDateString("pt-BR")} a ${fim.toLocaleDateString("pt-BR")}` };
  }
  const ini = new Date(d.getFullYear(), d.getMonth(), 1);
  const fim = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { inicio: isoLocal(ini), fim: isoLocal(fim), rotulo: ini.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) };
}

/** Traduz erros do banco para mensagens que o usuário entende */
export function mensagemErro(e: { code?: string; message?: string } | null | undefined): string {
  if (!e) return "Não foi possível salvar.";
  const m = e.message || "";
  if (m.includes("ULTIMO_GESTOR")) return "O sistema precisa de pelo menos um gestor ativo. Cadastre outro gestor antes.";
  if (m.includes("SEM_PERMISSAO")) return "Só o gestor pode alterar acesso, e-mail e login.";
  if (m.includes("tp_avaliacao_so_presente")) return "Nota e aproveitamento só podem ser dados para quem participou.";
  if (e.code === "23505") {
    if (m.includes("email")) return "Já existe um colaborador com este e-mail.";
    if (m.includes("nome")) return "Já existe um registro com este nome.";
    return "Este registro já existe.";
  }
  if (e.code === "23503") return "Este registro está ligado a outros dados e não pode ser removido.";
  if (e.code === "23514") return "Algum campo está com valor inválido. Revise o formulário.";
  if (e.code === "PGRST204" || e.code === "42703")
    return "O banco ainda não tem este campo. Rode no Supabase o arquivo mais novo da pasta supabase/migrations e tente de novo.";
  if (e.code === "42501" || m.includes("row-level security")) return "Você não tem permissão para esta ação.";
  return "Não foi possível salvar. Tente de novo.";
}
