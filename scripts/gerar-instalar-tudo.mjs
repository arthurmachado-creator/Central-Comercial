// Junta todas as migrações em supabase/instalar_tudo.sql (para instalar o banco num projeto novo de uma vez).
// Rodar: npm run db:instalar-tudo
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const pasta = "supabase/migrations/";
const arquivos = readdirSync(pasta).filter((f) => f.endsWith(".sql")).sort();
const cabecalho =
  `-- INSTALAÇÃO COMPLETA DO BANCO (gerado de supabase/migrations: ${arquivos.join(", ")})\n` +
  `-- Use num projeto NOVO: cole tudo no SQL Editor e clique em Run.\n` +
  `-- Num projeto que já tem as migrações anteriores, rode só os arquivos novos da pasta migrations.\n\n`;
writeFileSync(
  "supabase/instalar_tudo.sql",
  cabecalho + arquivos.map((f) => `-- ===== ${f} =====\n` + readFileSync(pasta + f, "utf8")).join("\n\n"),
  "utf8",
);
console.log("supabase/instalar_tudo.sql gerado com:", arquivos.join(", "));
