// Teste de fumaça contra o servidor rodando (local ou publicado), sem login:
// páginas públicas abrem, áreas internas e exportações exigem login, cabeçalhos de segurança presentes.
// Rodar: npm run test:fumaca            (padrão http://localhost:3000)
//        BASE=https://seu-endereco npm run test:fumaca
const BASE = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
let ok = 0, falhas = 0;
const espera = (cond, nome, det) => {
  if (cond) { ok++; console.log("  ✔ " + nome); } else { falhas++; console.log("  ✘ " + nome + (det ? " → " + det : "")); }
};
const pega = (p) => fetch(BASE + p, { redirect: "manual" });

console.log(`Servidor: ${BASE}\n`);
for (const p of ["/login", "/primeiro-acesso", "/esqueci-senha"]) {
  const r = await pega(p);
  const html = await r.text();
  espera(r.status === 200 && html.includes("Grupo Silva"), `${p} abre (200)`, r.status);
}
{
  const r = await pega("/auth/confirmar");
  espera([302, 303, 307, 308].includes(r.status) && (r.headers.get("location") ?? "").includes("/esqueci-senha?erro=link"), "link de senha inválido volta para 'Esqueci minha senha'", `${r.status} ${r.headers.get("location")}`);
  const r2 = await pega("/auth/confirmar?code=falso&proximo=https://site-malicioso.com");
  const loc = r2.headers.get("location") ?? "";
  espera(!loc.includes("site-malicioso"), "link de senha não redireciona para outro site", loc);
  const login = await (await pega("/login")).text();
  espera(login.includes("/esqueci-senha"), "tela de login tem o link 'Esqueci minha senha'");
}
const internas = ["/nova-senha", "/semanal", "/", "/equipe", "/presenca", "/rotina", "/reunioes", "/sdr", "/vendas", "/metas", "/performance", "/alertas", "/lideranca", "/relatorios", "/cadastros", "/treinamentos"];
for (const p of internas) {
  const r = await pega(p);
  espera([302, 303, 307, 308].includes(r.status) && (r.headers.get("location") ?? "").includes("/login"), `${p} sem login vai para /login`, `${r.status} ${r.headers.get("location")}`);
}
for (const p of ["/relatorios/excel?periodo=mes", "/relatorios/pdf?periodo=mes"]) {
  const r = await pega(p);
  const tipo = r.headers.get("content-type") ?? "";
  espera(!tipo.includes("pdf") && !tipo.includes("spreadsheet"), `${p} não entrega arquivo sem login`, `${r.status} ${tipo}`);
}
const h = (await pega("/login")).headers;
espera(h.get("x-frame-options") === "DENY", "cabeçalho X-Frame-Options: DENY");
espera(h.get("x-content-type-options") === "nosniff", "cabeçalho X-Content-Type-Options: nosniff");
espera((h.get("strict-transport-security") ?? "").includes("max-age"), "cabeçalho Strict-Transport-Security");
espera(!h.get("x-powered-by"), "não revela a tecnologia (sem X-Powered-By)");

console.log(`\n${ok} verificações passaram, ${falhas} falharam.`);
process.exit(falhas ? 1 : 0);
