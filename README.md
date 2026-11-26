# Central Comercial · Grupo Silva

Central de comando da operação comercial: presença, rotina do time, treinamentos, prospecção dos SDRs, agenda de reuniões, vendas, metas com semáforo, alertas automáticos, gestão do líder (feedbacks, planos de ação, PDI) e relatórios com exportação para Excel e PDF.

- Arquitetura, modelo de dados e permissões: [docs/ARQUITETURA.md](docs/ARQUITETURA.md)
- Checklist antes de liberar para o time: [docs/PRODUCAO.md](docs/PRODUCAO.md)
- Roteiro de testes finais: [docs/ROTEIRO_DE_TESTES.md](docs/ROTEIRO_DE_TESTES.md)

## Módulos

| Menu | Para quê |
|---|---|
| Painel do gestor | Indicadores do dia, semana ou mês, ranking com semáforo e alertas |
| Alertas | 14 tipos de alerta automático, com link para onde agir |
| Metas e performance | Metas por pessoa, equipe, função ou geral; atingimento e ranking |
| Rotina do time | Encontros fixos da semana (daily, treinamento) com chamada de cada um |
| Prospecção | Lançamento diário do SDR por cliente (prospecções, ligações, contatos, leads) |
| Reuniões | Agenda com status, resultado (venda, perda e motivo) e remarcação |
| Painel dos SDRs | Ranking, conexão, conversão, comparecimento e funil |
| Vendas | Faturamento, conversão, ticket médio, negociações e motivos de perda |
| Gestão do líder | Feedback, reconhecimento, advertência, plano de ação e PDI com linha do tempo |
| Relatórios | Diário, semanal e mensal, com Excel e PDF |
| Presença | Chamada do dia, atraso automático e relatório mensal de assiduidade |
| Treinamentos | Calendário, convocação, presença, nota e quem precisa de desenvolvimento |
| Colaboradores, Equipes, Cadastros | Cadastros, níveis de acesso, clientes e motivos de perda |

## Instalar do zero

1. **Banco:**
   - Crie um projeto em https://supabase.com.
   - Em **SQL Editor**, rode `supabase/instalar_tudo.sql` (tudo de uma vez).
   - Em **Authentication > Sign In / Providers > Email**, desligue "Confirm email".
2. **Variáveis:** copie `.env.example` para `.env.local` e preencha a URL e a chave *publishable* (Project Settings > API).
3. **Rodar no computador:**
   ```powershell
   npm.cmd install
   npm.cmd run rapido
   ```
   Abra http://localhost:3000 e clique em **Criar minha senha**. O primeiro cadastro vira gestor.

> No Windows use `npm.cmd`: o PowerShell bloqueia o `npm` comum por política de scripts.

## Atualizar um banco que já existe

Rode no SQL Editor só os arquivos novos de `supabase/migrations`, em ordem. Todos a partir do 0003 podem ser rodados mais de uma vez sem erro.

## Testes

```powershell
npm.cmd run test:db
npm.cmd run test:exportar
npm.cmd run typecheck
```

- `test:db`: roda todas as migrações num Postgres local (PGlite) e confere 93 regras: cadastro por convite, permissões dos 3 níveis, validações, cálculos, metas, alertas, rotina, gestão do líder e auditoria.
- `test:exportar`: gera um Excel e um PDF de exemplo em `tests/saida`.
- `typecheck`: confere os tipos de todo o código.

## Publicar

Veja [docs/PRODUCAO.md](docs/PRODUCAO.md). Hospedagem recomendada: Vercel, com as duas variáveis do `.env.local`.
