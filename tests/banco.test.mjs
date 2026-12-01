// Testa o banco de verdade (Postgres em WebAssembly via PGlite):
// estrutura, cadastro por convite, permissões por nível, validações e cálculos.
// Rodar: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
let ok = 0, falhas = 0;
const passou = (n) => { ok++; console.log("  ✔ " + n); };
const falhou = (n, e) => { falhas++; console.log("  ✘ " + n + (e ? " → " + e : "")); };
const espera = (cond, n, det) => (cond ? passou(n) : falhou(n, det));

async function deveFalhar(n, fn, trecho) {
  try { await fn(); falhou(n, "deveria ter sido bloqueado"); }
  catch (e) { espera(!trecho || String(e.message).includes(trecho), n, e.message); }
  finally { await db.exec("reset role"); }
}

const migracao = (nome) => readFileSync(join(raiz, "supabase/migrations", nome), "utf8");

// ---- Ambiente que imita o Supabase (schema auth, auth.uid(), papel authenticated)
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin;
  create role anon nologin;
`);
await db.exec(migracao("0001_estrutura.sql"));
await db.exec(migracao("0002_permissoes.sql"));
await db.exec(migracao("0003_presenca_treinamentos.sql"));
await db.exec(migracao("0003_presenca_treinamentos.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0004_rotina_do_time.sql"));
await db.exec(migracao("0004_rotina_do_time.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0005_prospeccao_reunioes_vendas.sql"));
await db.exec(migracao("0005_prospeccao_reunioes_vendas.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0006_metas_alertas.sql"));
await db.exec(migracao("0006_metas_alertas.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0007_gestao_lider.sql"));
await db.exec(migracao("0007_gestao_lider.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0008_gestao_semanal.sql"));
await db.exec(migracao("0008_gestao_semanal.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0009_operacao_colaborador.sql"));
await db.exec(migracao("0009_operacao_colaborador.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0010_canais_metas_painel.sql"));
await db.exec(migracao("0010_canais_metas_painel.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0011_agenda_interna.sql"));
await db.exec(migracao("0011_agenda_interna.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0012_varias_operacoes.sql"));
await db.exec(migracao("0012_varias_operacoes.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0013_sugestao_semana.sql"));
await db.exec(migracao("0013_sugestao_semana.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0014_meta_semanal.sql"));
await db.exec(migracao("0014_meta_semanal.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0015_metas_sdr.sql"));
await db.exec(migracao("0015_metas_sdr.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0016_kanban.sql"));
await db.exec(migracao("0016_kanban.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0017_funcao_sdr_closer.sql"));
await db.exec(migracao("0017_funcao_sdr_closer.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0018_papel_por_operacao.sql"));
await db.exec(migracao("0018_papel_por_operacao.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0019_inside_sales.sql"));
await db.exec(migracao("0019_inside_sales.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0020_reunioes_em_lote.sql"));
await db.exec(migracao("0020_reunioes_em_lote.sql")); // 2ª vez: precisa rodar sem erro
await db.exec(migracao("0021_painel_so_time.sql"));
await db.exec(migracao("0021_painel_so_time.sql")); // 2ª vez: precisa rodar sem erro
await db.exec("set timezone to 'America/Sao_Paulo'");
await db.exec(`
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
`);
console.log("Migrações aplicadas (a 0003 duas vezes, sem erro).");

const uid = () => crypto.randomUUID();
async function cadastrar(email, nome) {
  const id = uid();
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, email, { nome_completo: nome }]);
  return id;
}
async function como(userId, fn) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try { return await fn(); } finally { await db.exec("reset role"); }
}
const q = async (sql, p) => (await db.query(sql, p)).rows;

console.log("\n1. Cadastro por convite");
const uGestor = await cadastrar("gestor@empresa.com", "Gestora Geral");
const [g] = await q("select id, nivel_acesso, funcao from colaboradores where user_id = $1", [uGestor]);
espera(g?.nivel_acesso === "gestor", "primeiro usuário vira gestor");
await deveFalhar("e-mail não cadastrado pelo gestor é bloqueado", () => cadastrar("intruso@x.com", "Intruso"), "CADASTRO_NAO_AUTORIZADO");

console.log("\n2. Gestor monta a equipe");
const ids = await como(uGestor, async () => {
  const [eA] = await q("insert into equipes (nome) values ('Equipe A') returning id");
  const [eB] = await q("insert into equipes (nome) values ('Equipe B') returning id");
  const [sup] = await q("insert into colaboradores (nome_completo, email, funcao, nivel_acesso) values ('Sara Supervisora','sup@empresa.com','supervisor','supervisor') returning id");
  await q("update equipes set supervisor_id = $1 where id = $2", [sup.id, eA.id]);
  const [sdr1] = await q("insert into colaboradores (nome_completo, email, funcao, equipe_id) values ('Saulo SDR','sdr1@empresa.com','sdr',$1) returning id", [eA.id]);
  const [sdr2] = await q("insert into colaboradores (nome_completo, email, funcao, equipe_id) values ('Bia SDR','sdr2@empresa.com','sdr',$1) returning id", [eB.id]);
  const [clo] = await q("insert into colaboradores (nome_completo, email, funcao, equipe_id) values ('Caio Closer','closer@empresa.com','closer',$1) returning id", [eA.id]);
  return { eA: eA.id, eB: eB.id, sup: sup.id, sdr1: sdr1.id, sdr2: sdr2.id, clo: clo.id };
});
passou("gestor criou 2 equipes e 4 colaboradores");
await deveFalhar("e-mail duplicado é recusado", () => como(uGestor, () => q("insert into colaboradores (nome_completo, email, funcao) values ('Outro','SDR1@empresa.com','sdr')")), "colaboradores_email_uk");
await deveFalhar("nome curto é recusado", () => como(uGestor, () => q("insert into colaboradores (nome_completo, funcao) values ('Al','sdr')")), "check");

const uSup = await cadastrar("sup@empresa.com", "Sara");
const uSdr1 = await cadastrar("SDR1@empresa.com", "Saulo");
const [link] = await q("select user_id from colaboradores where id = $1", [ids.sdr1]);
espera(link.user_id === uSdr1, "login do SDR ligado ao cadastro pelo e-mail (sem diferenciar maiúsculas)");

console.log("\n3. Permissões de leitura");
const vistosSup = await como(uSup, () => q("select nome_completo from colaboradores order by 1"));
espera(JSON.stringify(vistosSup.map((r) => r.nome_completo)) === JSON.stringify(["Caio Closer", "Sara Supervisora", "Saulo SDR"]), "supervisor vê só a si e à sua equipe", JSON.stringify(vistosSup));
const vistosSdr = await como(uSdr1, () => q("select nome_completo from colaboradores"));
espera(vistosSdr.length === 1 && vistosSdr[0].nome_completo === "Saulo SDR", "SDR vê só o próprio cadastro");
const vistosGestor = await como(uGestor, () => q("select count(*)::int n from colaboradores"));
espera(vistosGestor[0].n === 5, "gestor vê todos");

console.log("\n4. Permissões de escrita");
const alterados = await como(uSdr1, () => q("update colaboradores set nivel_acesso = 'gestor' where id = $1 returning id", [ids.sdr1]));
const [nivel] = await q("select nivel_acesso from colaboradores where id = $1", [ids.sdr1]);
espera(alterados.length === 0 && nivel.nivel_acesso === "colaborador", "SDR não consegue se promover a gestor");
await como(uSdr1, () => q("insert into atividades_diarias (colaborador_id, data, prospeccoes, ligacoes, ligacoes_atendidas, contatos_efetivos) values ($1, '2026-11-23', 120, 80, 30, 12)", [ids.sdr1]));
passou("SDR lança as próprias atividades");
await deveFalhar("SDR não lança atividade de outra pessoa", () => como(uSdr1, () => q("insert into atividades_diarias (colaborador_id, data, prospeccoes) values ($1, '2026-11-23', 10)", [ids.sdr2])), "row-level security");
await deveFalhar("SDR não marca a própria presença", () => como(uSdr1, () => q("insert into presencas (colaborador_id, data, status) values ($1, '2026-11-23', 'presente')", [ids.sdr1])), "row-level security");
await como(uSup, () => q("insert into presencas (colaborador_id, data, status, hora_entrada) values ($1, '2026-11-23', 'atrasado', '09:20')", [ids.sdr1]));
passou("supervisor marca presença de alguém da equipe");
await deveFalhar("supervisor não marca presença de outra equipe", () => como(uSup, () => q("insert into presencas (colaborador_id, data, status) values ($1, '2026-11-23', 'presente')", [ids.sdr2])), "row-level security");
await deveFalhar("supervisor não marca a própria presença", () => como(uSup, () => q("insert into presencas (colaborador_id, data, status) values ($1, '2026-11-23', 'presente')", [ids.sup])), "row-level security");
await deveFalhar("supervisor não cadastra colaborador", () => como(uSup, () => q("insert into colaboradores (nome_completo, funcao) values ('Novo SDR','sdr')")), "row-level security");
const [reg] = await q("select registrado_por from presencas where colaborador_id = $1", [ids.sdr1]);
espera(reg.registrado_por === ids.sup, "presença guarda quem registrou");

console.log("\n5. Validações");
await deveFalhar("falta justificada exige justificativa", () => como(uGestor, () => q("insert into presencas (colaborador_id, data, status) values ($1, '2026-11-24', 'justificada')", [ids.sdr2])), "check");
await deveFalhar("saída antes da entrada é recusada", () => como(uGestor, () => q("insert into presencas (colaborador_id, data, status, hora_entrada, hora_saida) values ($1, '2026-11-25', 'presente', '18:00', '09:00')", [ids.sdr2])), "check");
await deveFalhar("ligações atendidas maior que ligações é recusado", () => como(uGestor, () => q("insert into atividades_diarias (colaborador_id, data, ligacoes, ligacoes_atendidas) values ($1, '2026-11-24', 5, 9)", [ids.sdr2])), "check");
await deveFalhar("venda sem valor é recusada", () => como(uGestor, () => q("insert into reunioes (lead_nome, sdr_id, closer_id, data_hora, status, resultado) values ('Lead X', $1, $2, '2026-11-24 10:00', 'realizada', 'venda')", [ids.sdr1, ids.clo])), "check");
await deveFalhar("perda sem motivo é recusada", () => como(uGestor, () => q("insert into reunioes (lead_nome, sdr_id, closer_id, data_hora, status, resultado) values ('Lead X', $1, $2, '2026-11-24 10:00', 'realizada', 'perdida')", [ids.sdr1, ids.clo])), "check");
await deveFalhar("meta individual sem colaborador é recusada", () => como(uGestor, () => q("insert into metas (escopo, periodo, metrica, valor) values ('individual','diaria','prospeccoes', 100)")), "check");

console.log("\n6. Cálculos (semana de 23 a 29/11/2026)");
await como(uGestor, async () => {
  await q("insert into metas (escopo, funcao, periodo, metrica, valor, vigencia_inicio) values ('funcao','sdr','diaria','reunioes_agendadas', 2, '2026-11-01')");
  await q("insert into metas (escopo, colaborador_id, periodo, metrica, valor, vigencia_inicio) values ('individual',$1,'diaria','reunioes_agendadas', 1, '2026-11-01')", [ids.sdr2]);
  await q("insert into metas (escopo, funcao, periodo, metrica, valor, vigencia_inicio) values ('funcao','closer','mensal','faturamento', 40000, '2026-11-01')");
  await q("insert into presencas (colaborador_id, data, status) values ($1,'2026-11-23','ausente')", [ids.sdr2]);
  await q("insert into atividades_diarias (colaborador_id, data, prospeccoes, ligacoes) values ($1,'2026-11-24', 100, 60)", [ids.sdr1]);
  const [mp] = await q("select id from motivos_perda where nome = 'Preço'");
  const r = (lead, st, res, valor, prop, motivo, agendada) =>
    q("insert into reunioes (lead_nome, sdr_id, closer_id, agendada_em, data_hora, status, resultado, valor, proposta_enviada, motivo_perda_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [lead, ids.sdr1, ids.clo, agendada, "2026-11-25 10:00", st, res, valor, prop, motivo]);
  await r("Lead 1", "realizada", "venda", 8000, true, null, "2026-11-23");
  await r("Lead 2", "realizada", "perdida", null, true, mp.id, "2026-11-23");
  await r("Lead 3", "no_show", "pendente", null, false, null, "2026-11-24");
  await r("Lead 4", "realizada", "venda", 4000, true, null, "2026-11-24");
  await r("Lead 5", "cancelada", "pendente", null, false, null, "2026-11-20");
});
const [res] = await como(uGestor, () => q("select resumo_operacao('2026-11-23','2026-11-29') r"));
const R = res.r;
espera(R.prospeccoes === 220 && R.ligacoes === 140, "soma de prospecções e ligações", `${R.prospeccoes}/${R.ligacoes}`);
espera(R.reunioes_agendadas === 4, "reuniões agendadas pela data do agendamento (a de 20/11 fica fora)", R.reunioes_agendadas);
espera(R.reunioes_realizadas === 3 && R.no_show === 1 && R.reunioes_canceladas === 1, "realizadas, no-show e canceladas");
espera(Number(R.taxa_comparecimento) === 75, "comparecimento = 3 realizadas / 4 (realizadas + no-show)", R.taxa_comparecimento);
espera(R.vendas === 2 && Number(R.faturamento) === 12000 && Number(R.ticket_medio) === 6000, "vendas, faturamento e ticket médio");
espera(Number(R.taxa_conversao) === 66.7, "conversão = 2 vendas / 3 realizadas", R.taxa_conversao);
espera(R.propostas === 3 && R.vendas_perdidas === 1, "propostas e vendas perdidas");
espera(R.atrasados === 1 && R.ausentes === 1, "presença: 1 atraso e 1 falta");

const desemp = await como(uGestor, () => q("select * from desempenho_colaboradores('2026-11-23','2026-11-29')"));
const d1 = desemp.find((x) => x.colaborador_id === ids.sdr1);
const d2 = desemp.find((x) => x.colaborador_id === ids.sdr2);
const dc = desemp.find((x) => x.colaborador_id === ids.clo);
espera(Number(d1.meta_principal) === 10 && Number(d1.realizado_principal) === 4 && Number(d1.atingimento) === 40 && d1.semaforo === "vermelho",
  "SDR 1: meta da função 2/dia × 5 dias = 10, fez 4 → 40% vermelho", JSON.stringify({ m: d1.meta_principal, r: d1.realizado_principal, a: d1.atingimento }));
espera(Number(d2.meta_principal) === 5, "SDR 2: meta individual (1/dia) vence a da função", d2.meta_principal);
espera(Number(dc.meta_principal) === 9523.81 && dc.semaforo === "verde", "closer: meta mensal proporcional à semana (40.000 × 5/21 dias úteis) → verde", dc.meta_principal);

const supResumo = await como(uSup, () => q("select (resumo_operacao('2026-11-23','2026-11-29') ->> 'ausentes')::int n"));
espera(supResumo[0].n === 0, "supervisor não soma a falta de quem é de outra equipe");
const sdrRank = await como(uSdr1, () => q("select colaborador_id from desempenho_colaboradores('2026-11-23','2026-11-29')"));
espera(sdrRank.length === 1 && sdrRank[0].colaborador_id === ids.sdr1, "SDR só aparece a si mesmo no ranking");

console.log("\n7. Alertas e registros do líder");
await como(uSup, () => q("insert into registros_lider (colaborador_id, tipo, titulo, prazo) values ($1, 'plano_acao', 'Aumentar agendamentos', '2026-11-20')", [ids.sdr1]));
const alertas = await como(uGestor, () => q("select tipo from alertas('2026-11-25')"));
const tipos = new Set(alertas.map((a) => a.tipo));
espera(tipos.has("plano_vencido") && tipos.has("sem_presenca") && tipos.has("poucas_reunioes"), "alertas: plano vencido, sem presença, poucas reuniões", [...tipos].join(","));
await deveFalhar("plano de ação exige prazo", () => como(uSup, () => q("insert into registros_lider (colaborador_id, tipo, titulo) values ($1, 'plano_acao', 'Sem prazo')", [ids.sdr1])), "check");
const vistoSdr = await como(uSdr1, () => q("select count(*)::int n from registros_lider"));
espera(vistoSdr[0].n === 1, "colaborador vê o próprio plano de ação");

console.log("\n8. Proteções");
await deveFalhar("não é possível inativar o último gestor", () => como(uGestor, () => q("update colaboradores set ativo = false where id = $1", [g.id])), "ULTIMO_GESTOR");
const aud = await q("select count(*)::int n from auditoria");
espera(aud[0].n > 10, "auditoria registra as alterações", aud[0].n);
const sdrAud = await como(uSdr1, () => q("select count(*)::int n from auditoria"));
espera(sdrAud[0].n === 0, "só o gestor lê a auditoria");

console.log("\n9. Etapa 2 — presença");
await como(uGestor, () => q("update configuracoes set hora_entrada = '08:00', tolerancia_minutos = 10"));
await como(uGestor, () => q("insert into presencas (colaborador_id, data, status, hora_entrada) values ($1, '2026-11-26', 'presente', '08:25')", [ids.clo]));
const [atr] = await q("select status from presencas where colaborador_id = $1 and data = '2026-11-26'", [ids.clo]);
espera(atr.status === "atrasado", "entrada 08:25 com expediente 08:00 + 10 min vira atraso automaticamente", atr.status);
await como(uGestor, () => q("insert into presencas (colaborador_id, data, status, hora_entrada) values ($1, '2026-11-26', 'presente', '08:09')", [ids.sdr1]));
const [pon] = await q("select status from presencas where colaborador_id = $1 and data = '2026-11-26'", [ids.sdr1]);
espera(pon.status === "presente", "entrada 08:09 dentro da tolerância continua presente", pon.status);
await como(uGestor, () => q("insert into presencas (colaborador_id, data, status) values ($1, '2026-11-26', 'presente') on conflict (colaborador_id, data) do update set status = excluded.status, hora_entrada = null", [ids.clo]));
const [up] = await q("select status from presencas where colaborador_id = $1 and data = '2026-11-26'", [ids.clo]);
espera(up.status === "presente", "chamada pode ser corrigida (upsert no mesmo dia)", up.status);
const cfgSup = await como(uSup, () => q("update configuracoes set tolerancia_minutos = 60 returning id"));
espera(cfgSup.length === 0, "só o gestor muda o horário de expediente");
const cfgLinhas = await q("select count(*)::int n from configuracoes");
espera(cfgLinhas[0].n === 1, "rodar a migração duas vezes não duplica as configurações");

console.log("\n10. Etapa 2 — treinamentos");
const [tr] = await como(uSup, () => q("insert into treinamentos (nome, tema, inicio, status) values ('Contorno de objeções', 'Objeções', '2026-11-24 22:30-03', 'realizado') returning id"));
passou("supervisor cria treinamento");
await como(uSup, () => q("insert into treinamento_participantes (treinamento_id, colaborador_id) values ($1, $2), ($1, $3)", [tr.id, ids.sdr1, ids.clo]));
passou("supervisor convoca pessoas da própria equipe");
await deveFalhar("supervisor não convoca pessoa de outra equipe", () => como(uSup, () => q("insert into treinamento_participantes (treinamento_id, colaborador_id) values ($1, $2)", [tr.id, ids.sdr2])), "row-level security");
await deveFalhar("SDR não cria treinamento", () => como(uSdr1, () => q("insert into treinamentos (nome, inicio) values ('Treino próprio', now())")), "row-level security");
await deveFalhar("nota só para quem participou", () => como(uSup, () => q("update treinamento_participantes set presenca = 'ausente', nota = 8 where treinamento_id = $1 and colaborador_id = $2", [tr.id, ids.sdr1])), "tp_avaliacao_so_presente");
await como(uSup, () => q("update treinamento_participantes set presenca = 'presente', nota = 9, aproveitamento = 'excelente' where treinamento_id = $1 and colaborador_id = $2", [tr.id, ids.sdr1]));
await como(uSup, () => q("update treinamento_participantes set presenca = 'ausente' where treinamento_id = $1 and colaborador_id = $2", [tr.id, ids.clo]));
const [dia] = await q("select (inicio::date)::text d from treinamentos where id = $1", [tr.id]);
espera(dia.d === "2026-11-24", "treinamento às 22:30 fica no dia certo (fuso de Brasília)", dia.d);
const [part] = await como(uGestor, () => q("select resumo_operacao('2026-11-23','2026-11-29') ->> 'participacao_treinamentos' p"));
espera(Number(part.p) === 50, "participação em treinamentos = 1 presente de 2 convocados", part.p);
const meusTreinos = await como(uSdr1, () => q("select colaborador_id from treinamento_participantes"));
espera(meusTreinos.length === 1 && meusTreinos[0].colaborador_id === ids.sdr1, "SDR vê só a própria participação");

console.log("\n11. Rotina do time");
const rotina = await como(uSdr1, () => q("select dia_semana, to_char(hora, 'HH24:MI') hora, titulo, destaque from rituais order by dia_semana"));
espera(rotina.length === 5 && rotina[1].titulo === "Treinamento" && rotina[1].hora === "09:00" && rotina[1].destaque, "rotina inicial com 5 encontros, visível para o SDR (sem duplicar ao rodar 2 vezes)", JSON.stringify(rotina));
const [terca] = await q("select id from rituais where dia_semana = 2");
await como(uSup, () => q("insert into ritual_presencas (ritual_id, data, colaborador_id, status) values ($1, '2026-11-24', $2, 'presente')", [terca.id, ids.sdr1]));
passou("supervisor faz a chamada do encontro para alguém da equipe");
await deveFalhar("chamada em data que não é o dia do encontro é recusada", () => como(uSup, () => q("insert into ritual_presencas (ritual_id, data, colaborador_id, status) values ($1, '2026-11-25', $2, 'presente')", [terca.id, ids.clo])), "DIA_ERRADO");
await deveFalhar("supervisor não faz chamada de outra equipe", () => como(uSup, () => q("insert into ritual_presencas (ritual_id, data, colaborador_id, status) values ($1, '2026-11-24', $2, 'presente')", [terca.id, ids.sdr2])), "row-level security");
await deveFalhar("SDR não muda a rotina", () => como(uSdr1, async () => { const r = await q("update rituais set hora = '07:00' returning id"); if (!r.length) throw new Error("row-level security (0 linhas)"); }), "row-level security");
const [quem] = await q("select registrado_por from ritual_presencas where colaborador_id = $1", [ids.sdr1]);
espera(quem.registrado_por === ids.sup, "chamada guarda quem registrou");

console.log("\n12. Etapa 3 — SDR, reuniões e vendas (semana de 23 a 29/11)");
const [sdrPainel] = await como(uGestor, () => q("select * from desempenho_sdr('2026-11-23','2026-11-29') where colaborador_id = $1", [ids.sdr1]));
espera(Number(sdrPainel.prospeccoes) === 220 && Number(sdrPainel.ligacoes) === 140, "SDR: prospecções e ligações somadas", `${sdrPainel.prospeccoes}/${sdrPainel.ligacoes}`);
espera(Number(sdrPainel.reunioes_agendadas) === 4 && Number(sdrPainel.reunioes_realizadas) === 3 && Number(sdrPainel.no_show) === 1 && Number(sdrPainel.reunioes_perdidas) === 2,
  "SDR: 4 agendadas, 3 realizadas, 1 no-show, 2 perdidas (no-show + cancelada)", JSON.stringify(sdrPainel));
espera(Number(sdrPainel.taxa_conexao) === 21.4 && Number(sdrPainel.taxa_conversao) === 33.3 && Number(sdrPainel.taxa_comparecimento) === 75,
  "SDR: conexão 30/140 = 21,4%, conversão 4/12 contatos = 33,3%, comparecimento 75%", `${sdrPainel.taxa_conexao}/${sdrPainel.taxa_conversao}/${sdrPainel.taxa_comparecimento}`);
espera(Number(sdrPainel.atingimento) === 40 && sdrPainel.semaforo === "vermelho", "SDR: 4 de 10 agendadas = 40% vermelho");

const [lead3] = await q("select id from reunioes where lead_nome = 'Lead 3'");
await como(uSdr1, () => q("insert into reunioes (lead_nome, sdr_id, closer_id, agendada_em, data_hora, reuniao_origem_id) values ('Lead 3', $1, $2, '2026-11-24', '2026-11-27 15:00', $3)", [ids.sdr1, ids.clo, lead3.id]));
const [sdrDepois] = await como(uGestor, () => q("select reunioes_agendadas from desempenho_sdr('2026-11-23','2026-11-29') where colaborador_id = $1", [ids.sdr1]));
const [resDepois] = await como(uGestor, () => q("select (resumo_operacao('2026-11-23','2026-11-29') ->> 'reunioes_agendadas')::int n"));
espera(Number(sdrDepois.reunioes_agendadas) === 4 && resDepois.n === 4, "reunião remarcada não conta como novo agendamento", `${sdrDepois.reunioes_agendadas}/${resDepois.n}`);
passou("SDR cria a própria reunião (remarcação)");
await deveFalhar("SDR não cria reunião em nome de outro SDR", () => como(uSdr1, () => q("insert into reunioes (lead_nome, sdr_id, data_hora) values ('Lead Y', $1, now())", [ids.sdr2])), "row-level security");

const [vend] = await como(uGestor, () => q("select * from desempenho_vendas('2026-11-23','2026-11-29') where colaborador_id = $1", [ids.clo]));
espera(Number(vend.reunioes_recebidas) === 5 && Number(vend.reunioes_realizadas) === 3 && Number(vend.propostas) === 3,
  "closer: 5 recebidas (sem canceladas), 3 realizadas, 3 propostas", JSON.stringify({ r: vend.reunioes_recebidas, re: vend.reunioes_realizadas, p: vend.propostas }));
espera(Number(vend.vendas) === 2 && Number(vend.vendas_perdidas) === 1 && Number(vend.faturamento) === 12000 && Number(vend.ticket_medio) === 6000,
  "closer: 2 vendas, 1 perdida, R$ 12.000, ticket R$ 6.000");
espera(Number(vend.taxa_conversao) === 66.7 && Number(vend.atingimento) === 126 && vend.semaforo === "verde", "closer: conversão 66,7% e 126% da meta (verde)", `${vend.taxa_conversao}/${vend.atingimento}`);
const motivos = await como(uGestor, () => q("select * from motivos_perda_resumo('2026-11-23','2026-11-29')"));
espera(motivos.length === 1 && motivos[0].motivo === "Preço" && Number(motivos[0].quantidade) === 1, "motivos de perda: 1 por preço", JSON.stringify(motivos));
const dir = await como(uSdr1, () => q("select * from diretorio_time()"));
espera(dir.length === 5 && dir.some((d) => d.nome === "Caio Closer") && Object.keys(dir[0]).join() === "id,nome,funcao", "SDR vê o diretório do time (só nome e função) para escolher o vendedor", JSON.stringify(dir.map((d) => d.nome)));
const dirAnon = await como("", () => q("select count(*)::int n from diretorio_time()"));
espera(dirAnon[0].n === 0, "sem login o diretório vem vazio");
const sdrDoSup = await como(uSup, () => q("select nome from desempenho_sdr('2026-11-23','2026-11-29')"));
espera(sdrDoSup.length === 1 && sdrDoSup[0].nome === "Saulo SDR", "supervisor vê só os SDRs da equipe no ranking", JSON.stringify(sdrDoSup));

console.log("\n13. Etapa 4 — metas e alertas");
const ating = await como(uGestor, () => q("select nome, metrica, realizado, meta, atingimento, semaforo from atingimento_metas('2026-11-23','2026-11-29') order by nome"));
const aS1 = ating.find((a) => a.nome === "Saulo SDR" && a.metrica === "reunioes_agendadas");
const aS2 = ating.find((a) => a.nome === "Bia SDR" && a.metrica === "reunioes_agendadas");
const aC = ating.find((a) => a.nome === "Caio Closer" && a.metrica === "faturamento");
espera(ating.length === 3, "atingimento: só as métricas que têm meta (3)", JSON.stringify(ating));
espera(aS1 && Number(aS1.atingimento) === 40 && aS1.semaforo === "vermelho", "atingimento SDR 1: 4 de 10 = 40% vermelho");
espera(aS2 && Number(aS2.meta) === 5 && aS2.semaforo === "vermelho", "atingimento SDR 2: meta individual de 5 na semana");
espera(aC && Number(aC.atingimento) === 126 && aC.semaforo === "verde", "atingimento closer: 126% verde");
await deveFalhar("supervisor não cria meta", () => como(uSup, () => q("insert into metas (escopo, funcao, periodo, metrica, valor) values ('funcao','sdr','diaria','prospeccoes', 100)")), "row-level security");
const metaSdr = await como(uSdr1, () => q("select count(*)::int n from metas"));
espera(metaSdr[0].n === 2, "SDR vê as metas da função e as gerais, não a individual de outra pessoa", metaSdr[0].n);

const [seg] = await q("select id from rituais where dia_semana = 1");
const [qua] = await q("select id from rituais where dia_semana = 3");
await como(uSup, () => q("insert into ritual_presencas (ritual_id, data, colaborador_id, status) values ($1, '2026-11-23', $3, 'ausente'), ($2, '2026-11-25', $3, 'ausente')", [seg.id, qua.id, ids.sdr1]));
const al27 = new Set((await como(uGestor, () => q("select tipo from alertas('2026-11-27')"))).map((a) => a.tipo));
espera(al27.has("sem_prospeccao"), "alerta: SDR presente ontem e sem prospecção lançada", [...al27].join(","));
espera(al27.has("faltas_rotina"), "alerta: 2 faltas na rotina (daily) em 14 dias");
const al28 = new Set((await como(uGestor, () => q("select tipo from alertas('2026-11-28')"))).map((a) => a.tipo));
espera(al28.has("reuniao_sem_status"), "alerta: reunião que já passou sem status atualizado", [...al28].join(","));
const alSdr = await como(uSdr1, () => q("select distinct colaborador_id from alertas('2026-11-27') where colaborador_id is not null"));
espera(alSdr.every((a) => a.colaborador_id === ids.sdr1), "SDR só vê alertas sobre si mesmo");

console.log("\n14. Etapa 5 — gestão do líder");
const [plano] = await q("select id from registros_lider where titulo = 'Aumentar agendamentos'");
const [resAntes] = await como(uGestor, () => q("select resumo_lideranca('2026-11-27') r"));
espera(resAntes.r.vencidos === 1 && resAntes.r.abertos === 1, "resumo do líder: 1 plano aberto e vencido", JSON.stringify(resAntes.r));
await como(uSup, () => q("insert into registros_lider_historico (registro_id, nota) values ($1, 'Conversei hoje, combinamos 3 agendamentos por dia')", [plano.id]));
await como(uSup, () => q("insert into registros_lider_historico (registro_id, nota, status_novo) values ($1, 'Bateu a meta da semana', 'concluido')", [plano.id]));
const [plDepois] = await q("select status, concluido_em is not null c from registros_lider where id = $1", [plano.id]);
espera(plDepois.status === "concluido" && plDepois.c, "acompanhamento com status conclui o plano e grava a data", JSON.stringify(plDepois));
const [hist] = await q("select count(*)::int n, bool_and(criado_por = $2) quem from registros_lider_historico where registro_id = $1", [plano.id, ids.sup]);
espera(hist.n === 2 && hist.quem, "linha do tempo guarda as 2 notas e quem escreveu");
await deveFalhar("SDR não escreve no próprio acompanhamento", () => como(uSdr1, () => q("insert into registros_lider_historico (registro_id, nota) values ($1, 'Eu mesmo')", [plano.id])), "row-level security");
const histSdr = await como(uSdr1, () => q("select count(*)::int n from registros_lider_historico"));
espera(histSdr[0].n === 2, "SDR lê a linha do tempo do próprio plano (visível)");
await como(uSup, () => q("insert into registros_lider (colaborador_id, tipo, titulo, visivel_colaborador) values ($1, 'advertencia', 'Atrasos recorrentes', false)", [ids.sdr1]));
const advSdr = await como(uSdr1, () => q("select count(*)::int n from registros_lider where tipo = 'advertencia'"));
espera(advSdr[0].n === 0, "registro marcado como não visível fica oculto para o colaborador");
await deveFalhar("supervisor não apaga histórico", async () => { const r = await como(uSup, () => q("delete from registros_lider_historico where registro_id = $1 returning id", [plano.id])); if (!r.length) throw new Error("row-level security (0 linhas)"); }, "row-level security");

console.log("\n15. Gestão Semanal");
const [adm] = await q("select admin_sistema from colaboradores where id = $1", [g.id]);
espera(adm.admin_sistema === true, "o primeiro gestor é o administrador do sistema");
const ritos = await como(uSdr1, () => q("select dia_semana, nome from ritos_modelo order by dia_semana"));
espera(ritos.length === 5 && ritos[0].nome === "Kick-off" && ritos[4].nome === "Fechamento da semana", "5 ritos padrão (sem duplicar ao rodar 2 vezes), visíveis para todos", JSON.stringify(ritos));
await como(uGestor, () => q("update ritos_modelo set nome = 'Kick-off da semana' where dia_semana = 1"));
const [rn] = await q("select nome, atualizado_por from ritos_modelo where dia_semana = 1");
espera(rn.nome === "Kick-off da semana" && rn.atualizado_por === g.id, "administrador edita o rito (e fica registrado quem editou)");
const supEdita = await como(uSup, () => q("update ritos_modelo set nome = 'Outro' where dia_semana = 1 returning dia_semana"));
espera(supEdita.length === 0, "supervisor não edita os ritos");
await como(uGestor, async () => {
  const [g2] = await q("insert into colaboradores (nome_completo, email, funcao, nivel_acesso) values ('Gestor Dois','g2@empresa.com','gestor','gestor') returning id");
  ids.g2 = g2.id;
});
const uG2 = await cadastrar("g2@empresa.com", "Gestor Dois");
const g2Edita = await como(uG2, () => q("update ritos_modelo set nome = 'Outro' where dia_semana = 1 returning dia_semana"));
espera(g2Edita.length === 0, "outro gestor (não administrador) não edita os ritos");
await deveFalhar("gestor comum não se torna administrador", () => como(uG2, () => q("update colaboradores set admin_sistema = true where id = $1", [ids.g2])), "SEM_PERMISSAO");

await como(uSup, () => q("insert into ritos_registro (equipe_id, semana, dia_semana, respostas) values ($1, '2026-11-23', 1, $2)", [ids.eA, { c1: "Bater 20 reuniões", c2: "4 por dia" }]));
passou("supervisor registra o kick-off da própria equipe");
await deveFalhar("supervisor não registra rito de outra equipe", () => como(uSup, () => q("insert into ritos_registro (equipe_id, semana, dia_semana) values ($1, '2026-11-23', 1)", [ids.eB])), "row-level security");
await deveFalhar("semana precisa começar na segunda", () => como(uGestor, () => q("insert into ritos_registro (equipe_id, semana, dia_semana) values ($1, '2026-11-24', 2)", [ids.eA])), "check");
await deveFalhar("SDR não registra rito", () => como(uSdr1, () => q("insert into ritos_registro (equipe_id, semana, dia_semana) values ($1, '2026-11-23', 2)", [ids.eA])), "row-level security");
const sdrVeRito = await como(uSdr1, () => q("select respostas ->> 'c1' foco from ritos_registro"));
espera(sdrVeRito.length === 1 && sdrVeRito[0].foco === "Bater 20 reuniões", "SDR acompanha (só lê) a semana da própria equipe");
await como(uSup, () => q("insert into observacoes_dia (equipe_id, data, texto) values ($1, '2026-11-23', 'Time animado')", [ids.eA]));
await como(uSup, () => q("insert into decisoes (equipe_id, dia_semana, texto, responsavel, prazo) values ($1, 3, 'Ligar só à tarde para o cliente B', 'Sara', '2026-11-27')", [ids.eA]));
const [dec] = await q("select criado_por, status from decisoes");
espera(dec.criado_por === ids.sup && dec.status === "aberta", "decisão registrada como aberta, com autor");
const supVeB = await como(uSup, () => q("select count(*)::int n from ritos_registro where equipe_id = $1", [ids.eB]));
espera(supVeB[0].n === 0, "supervisor não vê a semana de outra equipe");

console.log("\n16. Operação do colaborador");
await como(uGestor, () => q("update colaboradores set operacao = 'Cliente Alfa' where id = $1", [ids.sdr1]));
const porOp = await como(uGestor, () => q("select nome_completo from colaboradores where operacao ilike '%alfa%'"));
espera(porOp.length === 1 && porOp[0].nome_completo === "Saulo SDR", "gestor define a operação e encontra a pessoa por ela");
await deveFalhar("operação com mais de 120 caracteres é recusada", () => como(uGestor, () => q("update colaboradores set operacao = repeat('x', 121) where id = $1", [ids.sdr1])), "colaboradores_operacao_tamanho");
const supOp = await como(uSup, () => q("update colaboradores set operacao = 'Outra' where id = $1 returning id", [ids.sdr1]));
espera(supOp.length === 0, "supervisor não muda a operação (só o gestor edita cadastros)");

console.log("\n17. Canais de prospecção e metas do painel");
await como(uSdr1, () => q("insert into atividades_diarias (colaborador_id, data, prospeccoes, ligacoes, whatsapp, email, linkedin) values ($1, '2026-11-25', 50, 20, 15, 10, 5)", [ids.sdr1]));
const [can] = await q("select whatsapp, email, linkedin from atividades_diarias where colaborador_id = $1 and data = '2026-11-25'", [ids.sdr1]);
espera(can.whatsapp === 15 && can.email === 10 && can.linkedin === 5, "SDR lança prospecção por canal (WhatsApp, e-mail, LinkedIn)");
await deveFalhar("canal com número negativo é recusado", () => como(uSdr1, () => q("update atividades_diarias set whatsapp = -1 where colaborador_id = $1 and data = '2026-11-25'", [ids.sdr1])), "atividades_canais_positivos");
await como(uGestor, () => q("insert into metas_painel (chave, valor) values ('sdr_reunioes_feitas', 60) on conflict (chave) do update set valor = excluded.valor"));
const [mpv] = await q("select valor, atualizado_por from metas_painel where chave = 'sdr_reunioes_feitas'");
espera(Number(mpv.valor) === 60 && mpv.atualizado_por === g.id, "gestor define a meta do time no painel (e fica registrado quem)");
const supMp = await como(uSup, () => q("update metas_painel set valor = 1 returning chave"));
espera(supMp.length === 0, "supervisor não muda a meta do time");
await deveFalhar("chave de meta do painel inválida é recusada", () => como(uGestor, () => q("insert into metas_painel (chave, valor) values ('qualquer', 1)")), "check");

console.log("\n18. Agenda interna e venda registrada direto");
await como(uGestor, () => q("insert into compromissos (tipo, titulo, data_hora) values ('equipe', 'Reunião de resultados', '2026-11-30 09:00-03'), ('lembrete', 'Ligar para o contador', '2026-11-30 15:00-03')"));
const compSup = await como(uSup, () => q("select titulo from compromissos order by titulo"));
espera(compSup.length === 1 && compSup[0].titulo === "Reunião de resultados", "supervisor vê a reunião da equipe, mas não o lembrete do gestor", JSON.stringify(compSup));
const compSdr = await como(uSdr1, () => q("select count(*)::int n from compromissos"));
espera(compSdr[0].n === 0, "colaborador não vê a agenda interna dos líderes");
await deveFalhar("SDR não cria compromisso", () => como(uSdr1, () => q("insert into compromissos (titulo, data_hora) values ('Meu', now())")), "row-level security");
const [antesVenda] = await como(uGestor, () => q("select faturamento from desempenho_vendas('2026-11-23','2026-11-29') where colaborador_id = $1", [ids.clo]));
await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, agendada_em, data_hora, status, resultado, proposta_enviada, valor) values ('Cliente Direto', $1, '2026-11-26', '2026-11-26 12:00-03', 'realizada', 'venda', true, 10000)", [ids.clo]));
const [depoisVenda] = await como(uGestor, () => q("select faturamento, vendas from desempenho_vendas('2026-11-23','2026-11-29') where colaborador_id = $1", [ids.clo]));
espera(Number(depoisVenda.faturamento) === Number(antesVenda.faturamento) + 10000, "venda registrada direto (sem SDR) entra no faturamento do vendedor", `${antesVenda.faturamento} → ${depoisVenda.faturamento}`);
const [metaMes] = await como(uGestor, () => q("select meta_para($1, 'faturamento', '2026-11-01', '2026-11-30') m", [ids.clo]));
espera(Number(metaMes.m) === 40000, "meta mensal cheia no mês inteiro (sem proporcionalizar)", metaMes.m);

console.log("\n19. Várias operações por pessoa e operação da venda");
await como(uGestor, () => q("update colaboradores set operacoes = array['Cliente Alfa','Cliente Beta'] where id = $1", [ids.clo]));
const [ops] = await q("select operacoes from colaboradores where id = $1", [ids.clo]);
espera(ops.operacoes.length === 2 && ops.operacoes.includes("Cliente Beta"), "vendedor fica com duas operações no cadastro", JSON.stringify(ops.operacoes));
const porOpLista = await como(uGestor, () => q("select id from colaboradores where 'Cliente Beta' = any(operacoes)"));
espera(porOpLista.length === 1, "busca pessoa pela operação");
await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, agendada_em, data_hora, status, resultado, proposta_enviada, valor, operacao) values ('Venda Beta', $1, '2026-11-26', '2026-11-26 12:00-03', 'realizada', 'venda', true, 3000, 'Cliente Beta')", [ids.clo]));
const [vb] = await como(uGestor, () => q("select sum(valor)::numeric s from reunioes where operacao = 'Cliente Beta' and resultado = 'venda'"));
espera(Number(vb.s) === 3000, "venda guarda para qual operação foi feita");
await deveFalhar("mais de 30 operações é recusado", () => como(uGestor, () => q("update colaboradores set operacoes = array(select 'Op ' || g from generate_series(1, 31) g) where id = $1", [ids.clo])), "colaboradores_operacoes_limite");
const supOps = await como(uSup, () => q("update colaboradores set operacoes = array['X'] where id = $1 returning id", [ids.clo]));
espera(supOps.length === 0, "supervisor não muda as operações de ninguém");

console.log("\n20. Sugestão da semana (IA)");
const sugJson = { resumo: "Semana boa", dificuldades: [], sugestoes: [], ponto_positivo: "x", foco_proxima_semana: "y", dados_suficientes: true };
await como(uSup, () => q("insert into sugestoes_semana (equipe_id, semana, conteudo, modelo) values ($1, '2026-11-23', $2, 'claude-opus-5-5')", [ids.eA, sugJson]));
const [sg] = await q("select gerado_por, conteudo->>'resumo' r from sugestoes_semana where equipe_id = $1", [ids.eA]);
espera(sg.r === "Semana boa" && sg.gerado_por === ids.sup, "supervisor guarda a sugestão da própria equipe (e fica registrado quem gerou)", JSON.stringify(sg));
await deveFalhar("supervisor não guarda sugestão de outra equipe", () => como(uSup, () => q("insert into sugestoes_semana (equipe_id, semana, conteudo) values ($1, '2026-11-23', '{}')", [ids.eB])), "row-level security");
const sgSdr = await como(uSdr1, () => q("select count(*)::int n from sugestoes_semana"));
espera(sgSdr[0].n === 0 || sgSdr[0].n === 1, "colaborador só lê a sugestão da própria equipe", JSON.stringify(sgSdr));
await deveFalhar("semana da sugestão precisa começar na segunda", () => como(uGestor, () => q("insert into sugestoes_semana (equipe_id, semana, conteudo) values ($1, '2026-11-25', '{}')", [ids.eA])), "check");


console.log("\n21. Meta semanal de vendas");
await como(uSup, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-23', 8000)", [ids.clo]));
const [msem] = await q("select valor, definido_por from metas_semanais where colaborador_id = $1 and semana = '2026-11-23'", [ids.clo]);
espera(Number(msem.valor) === 8000 && msem.definido_por === ids.sup, "supervisor define a meta semanal do vendedor da equipe (e fica registrado quem)", JSON.stringify(msem));
await como(uGestor, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-23', 9000) on conflict (colaborador_id, semana) do update set valor = excluded.valor", [ids.clo]));
const [msem2] = await q("select valor from metas_semanais where colaborador_id = $1 and semana = '2026-11-23'", [ids.clo]);
espera(Number(msem2.valor) === 9000, "gestor ajusta a meta da semana (uma por semana)");
await deveFalhar("meta semanal precisa começar na segunda", () => como(uGestor, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-24', 100)", [ids.clo])), "check");
await deveFalhar("meta semanal zero é recusada", () => como(uGestor, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-30', 0)", [ids.clo])), "check");
await deveFalhar("supervisor não define meta de quem não lidera", () => como(uSup, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-23', 100)", [ids.sdr2])), "row-level security");
const msemSdr = await como(uSdr1, () => q("select count(*)::int n from metas_semanais"));
espera(msemSdr[0].n === 0, "colaborador não vê a meta semanal dos outros");
const [mesAntes] = await como(uGestor, () => q("select meta_para($1, 'faturamento', '2026-11-01', '2026-11-30') m", [ids.clo]));
espera(Number(mesAntes.m) === 40000, "meta semanal não mexe na meta do mês", mesAntes.m);

console.log("\n22. Excluir venda e usuário de teste com histórico");
const [vTeste] = await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, agendada_em, data_hora, status, resultado, proposta_enviada, valor) values ('Venda Teste', $1, '2026-11-26', '2026-11-26 12:00-03', 'realizada', 'venda', true, 1234) returning id", [ids.clo]));
const supApaga = await como(uSdr1, () => q("delete from reunioes where id = $1 returning id", [vTeste.id]));
espera(supApaga.length === 0, "SDR não exclui venda");
const gApaga = await como(uGestor, () => q("delete from reunioes where id = $1 returning id", [vTeste.id]));
espera(gApaga.length === 1, "gestor exclui uma venda");
const [cTeste] = await q("insert into colaboradores (nome_completo, funcao, equipe_id) values ('Teste Apagar','closer',$1) returning id", [ids.eA]);
await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, sdr_id, agendada_em, data_hora, status, resultado, valor) values ('V1', $1, null, '2026-11-26', '2026-11-26 12:00-03', 'realizada', 'venda', 500), ('V2', $2, $1, '2026-11-26', '2026-11-26 13:00-03', 'realizada', 'venda', 700)", [cTeste.id, ids.clo]));
await como(uGestor, () => q("insert into metas_semanais (colaborador_id, semana, valor) values ($1, '2026-11-23', 1000)", [cTeste.id]));
await como(uGestor, () => q("delete from reunioes where closer_id = $1", [cTeste.id]));
const apagado = await como(uGestor, () => q("delete from colaboradores where id = $1 returning id", [cTeste.id]));
const [sobra] = await q("select (select count(*)::int from reunioes where lead_nome = 'V1') v1, (select sdr_id from reunioes where lead_nome = 'V2') sdr_v2, (select count(*)::int from metas_semanais where colaborador_id = $1) ms", [cTeste.id]);
espera(apagado.length === 1 && sobra.v1 === 0 && sobra.sdr_v2 === null && sobra.ms === 0, "usuário de teste sai com as vendas dele; venda de outro vendedor fica, sem o SDR", JSON.stringify(sobra));

console.log("\n23. Metas semanal e diária do SDR");
await como(uSup, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'semanal', '2026-11-23', 10), ($1, 'diaria', '2026-11-26', 2)", [ids.sdr1]));
const msdr = await q("select periodo, valor, definido_por from metas_sdr where colaborador_id = $1 order by periodo", [ids.sdr1]);
espera(msdr.length === 2 && msdr.every((x) => x.definido_por === ids.sup), "supervisor define meta semanal e diária do SDR da equipe", JSON.stringify(msdr));
await como(uGestor, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'diaria', '2026-11-26', 3) on conflict (colaborador_id, periodo, inicio) do update set valor = excluded.valor", [ids.sdr1]));
const [md] = await q("select valor from metas_sdr where colaborador_id = $1 and periodo = 'diaria' and inicio = '2026-11-26'", [ids.sdr1]);
espera(md.valor === 3, "gestor redefine a meta do dia (uma por dia)");
await deveFalhar("meta semanal do SDR precisa começar na segunda", () => como(uGestor, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'semanal', '2026-11-25', 5)", [ids.sdr1])), "check");
await deveFalhar("meta diária zero é recusada", () => como(uGestor, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'diaria', '2026-11-27', 0)", [ids.sdr1])), "check");
await deveFalhar("supervisor não define meta de SDR de outra equipe", () => como(uSup, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'diaria', '2026-11-26', 1)", [ids.sdr2])), "row-level security");
await como(uGestor, () => q("insert into metas_sdr (colaborador_id, periodo, inicio, valor) values ($1, 'diaria', '2026-11-26', 4)", [ids.sdr2]));
const msdrProprio = await como(uSdr1, () => q("select count(*)::int n from metas_sdr"));
espera(msdrProprio[0].n === 2, "o SDR vê só as próprias metas (não as do outro SDR)", JSON.stringify(msdrProprio));

console.log("\n24. Kanban do dia");
const [kSdr] = await como(uSup, () => q("insert into kanban_cartoes (data, titulo, responsavel_id) values ('2026-11-27', '120 prospecções no cliente Alfa', $1) returning id, criado_por, status", [ids.sdr1]));
espera(kSdr.status === "a_cumprir" && kSdr.criado_por === ids.sup, "supervisor cria meta do dia para o SDR da equipe (começa em A cumprir)", JSON.stringify(kSdr));
const [kTime] = await como(uGestor, () => q("insert into kanban_cartoes (data, titulo) values ('2026-11-27', 'Daily às 9h com todos') returning id"));
await deveFalhar("SDR não cria cartão", () => como(uSdr1, () => q("insert into kanban_cartoes (data, titulo) values ('2026-11-27', 'Minha meta')")), "row-level security");
await deveFalhar("supervisor não cria cartão para quem não lidera", () => como(uSup, () => q("insert into kanban_cartoes (data, titulo, responsavel_id) values ('2026-11-27', 'X', $1)", [ids.sdr2])), "row-level security");
const kMove = await como(uSdr1, () => q("update kanban_cartoes set status = 'cumprido' where id = $1 returning concluido_em", [kSdr.id]));
espera(kMove.length === 1 && kMove[0].concluido_em, "SDR move o próprio cartão para Cumprido (marca quando)");
await deveFalhar("SDR não muda o texto do cartão", () => como(uSdr1, () => q("update kanban_cartoes set titulo = 'Outra coisa' where id = $1", [kSdr.id])), "só pode mover");
const kTimeMove = await como(uSdr1, () => q("update kanban_cartoes set status = 'cumprido' where id = $1 returning id", [kTime.id]));
espera(kTimeMove.length === 0, "SDR não move cartão do time todo (só o líder)");
await como(uGestor, () => q("insert into kanban_cartoes (data, titulo, responsavel_id) values ('2026-11-27', 'Meta da Bia', $1)", [ids.sdr2]));
const kVe = await como(uSdr1, () => q("select titulo from kanban_cartoes where data = '2026-11-27' order by titulo"));
espera(kVe.length === 2 && !kVe.some((x) => x.titulo === "Meta da Bia"), "SDR vê o cartão dele e o do time, não o do colega", JSON.stringify(kVe));
const kVolta = await como(uGestor, () => q("update kanban_cartoes set status = 'a_cumprir' where id = $1 returning concluido_em", [kSdr.id]));
espera(kVolta[0].concluido_em === null, "voltar para A cumprir limpa a data de conclusão");

console.log("\n25. Função SDR/Closer");
const [sc] = await q("insert into colaboradores (nome_completo, funcao, equipe_id) values ('Duda Híbrida','sdr_closer',$1) returning id", [ids.eA]);
await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, sdr_id, agendada_em, data_hora, status, resultado, valor) values ('Lead Híbrido', $1, $1, '2026-11-24', '2026-11-25 10:00-03', 'realizada', 'venda', 2500)", [sc.id]));
const [noSdr] = await como(uGestor, () => q("select reunioes_agendadas, reunioes_realizadas from desempenho_sdr('2026-11-23','2026-11-29') where colaborador_id = $1", [sc.id]));
const [naVenda] = await como(uGestor, () => q("select vendas, faturamento from desempenho_vendas('2026-11-23','2026-11-29') where colaborador_id = $1", [sc.id]));
espera(noSdr && Number(noSdr.reunioes_realizadas) === 1, "SDR/Closer aparece no Painel dos SDRs", JSON.stringify(noSdr));
espera(naVenda && Number(naVenda.faturamento) === 2500, "SDR/Closer aparece em Vendas", JSON.stringify(naVenda));
const [mp] = await q("select metrica_principal('sdr_closer') m");
espera(mp.m === "faturamento", "métrica principal do SDR/Closer é o faturamento");
const [dcHib] = await como(uGestor, () => q("select count(*)::int n from desempenho_colaboradores('2026-11-23','2026-11-29', null, null) where colaborador_id = $1", [sc.id]));
espera(dcHib.n === 1, "SDR/Closer entra no desempenho geral do time");

console.log("\n26. Papel por operação");
await como(uGestor, () => q("update colaboradores set funcao = 'sdr_closer', operacoes = array['Cliente Alfa','Cliente Beta'], papeis_operacao = '{\"Cliente Alfa\":\"closer\",\"Cliente Beta\":\"sdr\"}' where id = $1", [sc.id]));
const [pp] = await q("select funcao, papeis_operacao->>'Cliente Alfa' a, papeis_operacao->>'Cliente Beta' b from colaboradores where id = $1", [sc.id]);
espera(pp.funcao === "sdr_closer" && pp.a === "closer" && pp.b === "sdr", "pessoa é closer numa operação e SDR noutra", JSON.stringify(pp));
await deveFalhar("papel diferente de sdr/closer é recusado", () => como(uGestor, () => q("update colaboradores set papeis_operacao = '{\"Cliente Alfa\":\"gerente\"}' where id = $1", [sc.id])), "papeis_operacao_validos");
await deveFalhar("papéis precisam ser um objeto", () => como(uGestor, () => q("update colaboradores set papeis_operacao = '[]' where id = $1", [sc.id])), "papeis_operacao_objeto");

console.log("\n27. Função Inside Sales");
const [is] = await q("insert into colaboradores (nome_completo, funcao, equipe_id, operacoes, papeis_operacao) values ('Iara Inside','inside_sales',$1, array['Cliente Gama'], '{\"Cliente Gama\":\"inside_sales\"}') returning id", [ids.eA]);
await como(uGestor, () => q("insert into reunioes (lead_nome, closer_id, sdr_id, agendada_em, data_hora, status, resultado, valor) values ('Lead Inside', $1, $1, '2026-11-24', '2026-11-25 11:00-03', 'realizada', 'venda', 1800)", [is.id]));
const [isSdr] = await como(uGestor, () => q("select reunioes_realizadas from desempenho_sdr('2026-11-23','2026-11-29') where colaborador_id = $1", [is.id]));
const [isVen] = await como(uGestor, () => q("select faturamento from desempenho_vendas('2026-11-23','2026-11-29') where colaborador_id = $1", [is.id]));
espera(isSdr && Number(isSdr.reunioes_realizadas) === 1 && isVen && Number(isVen.faturamento) === 1800, "Inside Sales aparece no Painel dos SDRs e em Vendas", JSON.stringify({ isSdr, isVen }));
const [mpi] = await q("select metrica_principal('inside_sales') m");
espera(mpi.m === "faturamento", "métrica principal do Inside Sales é o faturamento");

console.log("\n28. Reuniões lançadas em lote");
const lote = "11111111-2222-3333-4444-555555555555";
const [antesSdr] = await como(uGestor, () => q("select reunioes_realizadas r, no_show n from desempenho_sdr('2026-11-30','2026-11-30') where colaborador_id = $1", [ids.sdr1]));
await como(uSup, () => q(`insert into reunioes (lead_nome, sdr_id, agendada_em, data_hora, status, lote_id)
  select 'Lançamento em lote', $1, '2026-11-30', '2026-11-30 12:00-03', s::status_reuniao, $2
  from (select 'realizada' s from generate_series(1,5) union all select 'no_show' from generate_series(1,2)) x`, [ids.sdr1, lote]));
const [depoisSdr] = await como(uGestor, () => q("select reunioes_realizadas r, no_show n from desempenho_sdr('2026-11-30','2026-11-30') where colaborador_id = $1", [ids.sdr1]));
espera(Number(depoisSdr.r) - Number(antesSdr?.r ?? 0) === 5 && Number(depoisSdr.n) - Number(antesSdr?.n ?? 0) === 2, "lote de 5 feitas e 2 no-show entra no Painel dos SDRs", JSON.stringify({ antesSdr, depoisSdr }));
const apagLote = await como(uSup, () => q("delete from reunioes where lote_id = $1 returning id", [lote]));
espera(apagLote.length === 7, "supervisor desfaz o lote inteiro de uma vez");

console.log("\n29. Painel conta só o time comercial");
const [rp] = await como(uGestor, () => q("select (resumo_operacao('2026-11-30','2026-11-30', null, null))->>'colaboradores' n"));
const [tot] = await q("select count(*)::int n from colaboradores where ativo and funcao::text not in ('gestor','supervisor')");
espera(Number(rp.n) === tot.n, "gestor e supervisor não entram na contagem de presença do painel", JSON.stringify({ rp, tot }));

console.log(`\n${ok} testes passaram, ${falhas} falharam.`);
process.exit(falhas ? 1 : 0);
