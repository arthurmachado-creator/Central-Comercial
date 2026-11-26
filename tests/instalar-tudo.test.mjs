// Confere que supabase/instalar_tudo.sql roda inteiro num banco vazio.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const db = new PGlite();
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as 'select null::uuid';
  create role authenticated nologin;
  create role anon nologin;
`);
await db.exec(readFileSync("supabase/instalar_tudo.sql", "utf8"));
const { rows } = await db.query("select count(*)::int n from information_schema.tables where table_schema = 'public'");
console.log(`instalar_tudo.sql OK: ${rows[0].n} tabelas criadas`);
