# Checklist de produção

Marque cada item antes de liberar o sistema para o time.

## Banco (Supabase)

- [ ] Todos os arquivos de `supabase/migrations` rodados **em ordem** (0001 a 0007). Num projeto novo, rode só `supabase/instalar_tudo.sql`.
- [ ] **Authentication > Sign In / Providers > Email**: "Confirm email" **desligado** e "Allow new users to sign up" **ligado**. O cadastro só funciona para e-mails que o gestor cadastrou, então isso não abre o sistema para estranhos.
- [ ] **Authentication > URL Configuration**:
  - **Site URL** = endereço publicado, por exemplo `https://central-comercial.vercel.app`.
  - Em **Redirect URLs**, inclua esse endereço com `/**` no fim.
- [ ] **Project Settings > General**: anote a **região** do projeto. O arquivo `vercel.json` usa `iad1` (Washington, EUA), que fica perto de projetos em *East US (N. Virginia)*. Se o seu estiver em outra região, troque:
  - *São Paulo* → `gru1`
  - *East US (Ohio)* → `cle1`
  - *West US* → `sfo1`
- [ ] **Database > Backups**: confira se o backup diário está ativo. O plano grátis guarda 7 dias; o Pro, 30.
- [ ] A chave `service_role` / `sb_secret_…` **não** está em nenhum arquivo do projeto nem na Vercel. O sistema só usa a chave pública.

## E-mail de "Esqueci minha senha"

- [ ] **Serviço de e-mail próprio (SMTP).** O e-mail embutido do Supabase só entrega para os membros do projeto **no Supabase** e manda poucos e-mails por hora. Para o time inteiro receber o link de senha nova, configure um serviço em **Project Settings → Authentication → SMTP Settings**: Resend, Brevo, Amazon SES ou o SMTP do Google Workspace da empresa.
- [ ] **Link que funciona em qualquer aparelho** (recomendado). Em **Authentication → Emails → Reset Password**, troque o link do modelo por:

  ```
  {{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery&proximo=/nova-senha
  ```

  Sem essa troca, o link do e-mail só funciona se for aberto **no mesmo navegador** em que a pessoa pediu a redefinição.
- [ ] **Site URL e Redirect URLs** configurados (seção do banco, acima). O link do e-mail usa esses endereços.

## Hospedagem (Vercel)

- [ ] Variáveis em **Settings > Environment Variables**, para Production, Preview e Development:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (a chave *publishable*)
  - `ANTHROPIC_API_KEY` (opcional, tipo **Sensitive**): liga a **Sugestão da semana** da sexta na Gestão Semanal. A chave é criada em console.anthropic.com → API Keys, fica só no servidor (nunca com `NEXT_PUBLIC_`) e é cobrada por uso (cada sugestão custa poucos centavos de dólar). Os registros das dailys da semana são enviados à Anthropic para gerar o resumo.
- [ ] Primeiro deploy concluído e o endereço abre a tela de login.
- [ ] Se quiser domínio próprio (ex.: `comercial.gruposilva.com.br`): configure em **Settings > Domains** e atualize a **Site URL** no Supabase.

## Segurança (já implementado)

- Permissões no banco (Row Level Security) para gestor, supervisor e colaborador, cobertas pelos testes automáticos.
- Cadastro por convite, proteção do último gestor e auditoria de todas as alterações.
- Cabeçalhos de segurança: o sistema não pode ser embutido em outros sites, usa HTTPS obrigatório e não envia dados de navegação a terceiros.
- Exportações (Excel/PDF) exigem login e respeitam as mesmas permissões das telas.

## Operação

- [ ] Gestor criado (primeiro cadastro) e e-mail de pelo menos mais um gestor de reserva cadastrado.
- [ ] Equipes, colaboradores, clientes, motivos de perda, rotina do time e metas cadastrados.
- [ ] Roteiro de testes (`docs/ROTEIRO_DE_TESTES.md`) executado com os três níveis de acesso.
- [ ] Time avisado do endereço e de como fazer o primeiro acesso.
