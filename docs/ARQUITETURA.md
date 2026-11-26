# Central de Comando Comercial — Arquitetura

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Frontend | Next.js 15 (App Router) + React 19 + TypeScript | Telas renderizadas no servidor, rotas protegidas, fácil de hospedar na Vercel |
| Estilo | Tailwind CSS 3 | Identidade azul/branco/cinza consistente, responsivo |
| Banco | Supabase (PostgreSQL) | Banco central, acessível de qualquer computador |
| Login | Supabase Auth (e-mail e senha) | Login individual por colaborador |
| Permissões | Row Level Security (RLS) no Postgres | A regra fica no banco: mesmo que alguém burle a tela, o banco não entrega o dado |
| Indicadores | Funções SQL (`resumo_operacao`, `desempenho_colaboradores`, `alertas`) | Um único cálculo para dashboard, relatórios e futuras integrações |

## Níveis de acesso

| Nível | Vê | Edita |
|---|---|---|
| **Gestor** | Tudo | Tudo: cadastros, metas, presença, reuniões, treinamentos, registros do líder |
| **Supervisor** | A si mesmo e aos colaboradores da equipe que supervisiona (ou que têm ele como supervisor direto) | Presença, atividades, reuniões, treinamentos e registros do líder da sua equipe |
| **Colaborador** | Só os próprios dados, metas, treinamentos e registros marcados como visíveis | Lança as próprias atividades diárias e as reuniões em que é SDR ou vendedor |

Regras de acesso:

- O cadastro é por convite. O gestor cadastra o colaborador com o e-mail, e a pessoa cria a senha em **Primeiro acesso**.
- O **primeiro usuário** que se cadastra num banco vazio vira automaticamente o **gestor**.
- Ninguém consegue se cadastrar com um e-mail que o gestor não cadastrou.
- O sistema não deixa remover ou rebaixar o último gestor.
- Toda inclusão, alteração ou exclusão nas tabelas principais fica registrada na tabela `auditoria` (quem, quando, antes e depois).

## Modelo de dados

```
equipes ─┬─< colaboradores >─ supervisor (colaboradores)
         │        │
         │        ├─< presencas            (1 por colaborador por dia)
         │        ├─< atividades_diarias   (por dia e, opcionalmente, por cliente)
         │        ├─< treinamento_participantes >─ treinamentos
         │        ├─< reunioes (sdr_id / closer_id) >─ clientes, motivos_perda
         │        ├─< registros_lider ─< registros_lider_historico
         │        └─< metas (individual)
         └─< metas (equipe)
```

**De onde vem cada número**

- **Prospecção, ligações, mensagens, contatos e leads**: vêm de `atividades_diarias`, que o colaborador ou o líder lança.
- **Reuniões agendadas**: contam pela data em que o SDR marcou (`agendada_em`).
- **Reuniões realizadas, no-show, canceladas e remarcadas**: contam pela data da reunião (`data_hora`).
- **Propostas, negociações, vendas, perdas, faturamento e motivos de perda**: vêm do resultado da reunião (`reunioes.resultado`). A venda fica sempre ligada a uma reunião, ao SDR que a gerou e ao vendedor que fechou.
- **Metas**: a mais específica vale (individual > equipe > função > geral). A meta diária é multiplicada pelos dias úteis do período. A semanal e a mensal são proporcionalizadas quando o filtro não cobre o período inteiro.
- **Semáforo**: verde a partir de 100% da meta, amarelo de 70% a 99%, vermelho abaixo de 70%.

## Preparado para CRM

- `colaboradores`, `clientes` e `reunioes` têm `id_externo` e `origem_externa` para casar registros vindos de um CRM (RD Station, Pipedrive, HubSpot…).
- A tabela `integracoes` guarda qual CRM está ligado e quando sincronizou. As chaves de API ficam em variáveis de ambiente do servidor, nunca no banco.
- Os indicadores saem de funções SQL. Uma integração só precisa gravar reuniões e atividades, e os números se recalculam sozinhos.

## Estrutura de pastas

```
supabase/migrations/   SQL do banco (tabelas, permissões, funções)
src/app/(auth)/        login e primeiro acesso
src/app/(app)/         telas internas (menu lateral)
src/lib/supabase/      clientes do Supabase (navegador, servidor, middleware)
src/lib/               tipos, validação, formatação
src/components/        componentes de interface
tests/                 testes do banco (permissões e cálculos)
```

## Etapas (todas concluídas)

1. **Arquitetura, banco e autenticação.** Tabelas, relacionamentos, permissões, funções de indicadores, login, primeiro acesso, menu por perfil e cadastro de equipe e colaboradores.
2. **Presença e treinamentos.** Chamada do dia, horários, justificativas, relatório de assiduidade, calendário de treinamentos, presença e avaliação.
3. **Prospecção (SDR), reuniões e vendas.** Lançamento diário, agenda de reuniões com status e resultado, ranking.
4. **Metas, dashboard e alertas.** Configuração de metas, semáforo, dashboard com filtros, alertas automáticos.
5. **Gestão do líder e relatórios.** Feedbacks, PDI, planos de ação com prazo, relatórios diário, semanal e mensal, exportação para Excel e PDF.
6. **Publicação.** Deploy na Vercel e checklist de produção.
