# Roteiro de testes finais

Faça na ordem, com o sistema publicado ou rodando no computador (`npm.cmd run rapido`). Cada passo tem o **resultado esperado**. Se algo der diferente, anote o número do passo e mande um print.

**O que você precisa:** 3 e-mails reais seus ou do time, para testar os três níveis de acesso:

- **G** — você, gestor
- **S** — um supervisor
- **C** — um SDR (colaborador)

Use uma janela anônima do navegador para entrar como S e C sem sair da sua conta.

> Faça num **dia útil** (segunda a sexta). Metas diárias valem só em dias úteis; num sábado, os cálculos do passo 28 em diante mostram "Sem meta".
>
> Os testes automáticos (`npm run test:db` e `npm run test:exportar`) já cobrem 93 regras do banco e as exportações. Este roteiro confere as telas de ponta a ponta.

---

## 1. Cadastro e acesso (como G)

1. **Equipes** → crie "Equipe Teste" com supervisor *nenhum* → aparece "Equipe criada".
2. **Colaboradores → Novo** → cadastre S (função Supervisor, nível Supervisor, e-mail de S). Volte em **Equipes** e coloque S como supervisor da "Equipe Teste".
3. **Colaboradores → Novo** → cadastre C (função SDR, nível Colaborador, e-mail de C, equipe "Equipe Teste").
4. **Colaboradores → Novo** → cadastre um closer "Closer Teste" (sem e-mail, equipe "Equipe Teste").
5. **Validação:** tente cadastrar outra pessoa com o e-mail de C → aparece "Já existe um colaborador com este e-mail".
6. Numa janela anônima, abra **Criar minha senha** com um e-mail **não** cadastrado → aparece "Este e-mail não foi cadastrado pelo gestor".
7. Na janela anônima, crie a senha de **C** → C entra e vê o menu de colaborador ("Minha prospecção", "Meus números", sem "Colaboradores").

## 2. Permissões

8. Como **C**: abra `/equipe` → é levado ao próprio cadastro, sem lista do time.
9. Como **C**: em **Reuniões → Agendar**, a lista de vendedores mostra o "Closer Teste" (diretório do time).
10. Como **S** (crie a senha em outra janela anônima): em **Colaboradores** aparecem só S, C e "Closer Teste". Não há botão "Novo colaborador".
11. Como **S**: em **Presença**, S não aparece na própria chamada.
12. Como **G**: tente inativar o próprio cadastro → botão bloqueado.

## 3. Presença e rotina (como G ou S)

13. **Presença → Expediente**: 08:00 com 10 min de tolerância.
14. Marque C como **Presente** com entrada **08:25** e salve → vira **Atrasado** sozinho.
15. Marque "Closer Teste" como **Falta justificada** sem justificativa → erro pedindo justificativa. Preencha e salve.
16. **Rotina do time** → card de hoje → marque C como Presente → o card mostra "1 de N presentes". N é o número de colaboradores ativos, sem contar gestores: S, C e o closer, mais quem você já tinha cadastrado.
17. **Relatório de presença** → C com "A" (atraso) hoje.

## 4. Treinamento (como G)

18. **Treinamentos → Novo**: tema qualquer, hoje, convoque C e "Closer Teste".
19. No treinamento, marque C **Presente** com nota **9** e salve. Marque o Closer **Faltou** com nota 5 → erro "Nota e aproveitamento só para quem participou". Apague a nota e salve como **Faltou**.
20. Clique em **Marcar como realizado** → participação no topo = **50%** (1 presente de 2).

## 5. Metas, prospecção, reuniões e vendas (cálculos)

21. **Metas → Nova meta**:
    - Função SDR → Prospecções → **100 por dia** → hoje em diante.
    - Função SDR → Reuniões agendadas → **2 por dia**.
    - Função Closer → Faturamento → **10.000 por dia**.
22. **Cadastros** → crie o cliente "Cliente Teste".
23. Como **C**: **Minha prospecção** → Cliente Teste → **80** prospecções, **40** ligações, **10** atendidas, **5** contatos efetivos → "Lançado". O cartão mostra **80 de 100 (80%)**, em amarelo.
24. Como **C**: tente lançar **20** atendidas com **10** ligações → erro de validação.
25. Como **C**: **Reuniões → Agendar** 2 reuniões para hoje, com C de SDR e "Closer Teste" de vendedor.
26. Como **G**: na 1ª reunião → **Realizada** → Resultado **Venda fechada** com **R$ 12.000,00**.
27. Na 2ª reunião → **No-show**.
28. **Painel dos SDRs** (período Dia), linha de C:
    - Prospecções 80
    - Conexão **25%** (10 ÷ 40)
    - Agendadas 2
    - Conversão **40%** (2 ÷ 5)
    - Comparecimento **50%** (1 ÷ 2)
    - Meta **100%** (2 de 2), em verde
29. **Vendas** (período Dia), "Closer Teste":
    - Faturamento R$ 12.000
    - Meta **120%**, em verde
    - Conversão **100%** (1 venda ÷ 1 realizada)
30. Na 2ª reunião, use **Remarcar** para amanhã. Em **Reuniões** (Dia) o total de **agendadas no período continua 2**: a remarcação não conta de novo.
31. **Metas e performance** (Dia): C com Prospecções 80% (amarelo) e Reuniões agendadas 100% (verde).
32. **Painel do gestor**: os cards de prospecções, reuniões, vendas e faturamento batem com os passos acima.

## 6. Gestão do líder e alertas

33. Como **S**: **Gestão do líder → Novo registro** → C → **Plano de ação** com prazo **ontem** → salvar.
34. **Alertas** → aparece "plano de ação … venceu" com o link **Abrir plano**.
35. No plano → **Novo acompanhamento** com "Mudar a situação para: Concluído" → a linha do tempo mostra a nota e o plano fica **Concluído**. O alerta some.
36. Como **S**: crie uma **Advertência** para C com "colaborador pode ver" desmarcado. Como **C**, em **Meu desenvolvimento**, ela **não** aparece, e o plano concluído aparece.

## 7. Relatórios e persistência

37. **Relatórios** (Semana) → confira as 9 seções.
38. Clique em **Baixar Excel** → arquivo com 8 abas. Clique em **Baixar PDF** → PDF no visual Grupo Silva.
39. Como **C**: baixe o PDF → só aparecem os números de C.
40. **Persistência:** feche o navegador, entre de novo em outro computador ou no celular → tudo continua lá.
41. **Auditoria:** como **G**, abra o cadastro de C → "Histórico de alterações" mostra as mudanças feitas.

## 8. Senha

42. **Trocar senha:** como **C**, clique em **Trocar senha** (no rodapé do menu), defina uma senha nova → volta ao painel com "Senha alterada". Saia e entre com a senha nova.
43. **Esqueci minha senha:** saia, clique em **Esqueci minha senha** na tela de login e informe o e-mail de C → aparece a mensagem de link enviado. Abra o e-mail e clique no link → abre "Criar senha nova" → salve e entre com ela.
44. Informe na mesma tela um e-mail **sem** acesso → aparece a mesma mensagem (o sistema não revela quais e-mails existem) e nenhum e-mail chega.

> O passo 43 só funciona para o time depois de configurar o serviço de e-mail próprio (veja [PRODUCAO.md](PRODUCAO.md), seção "E-mail de Esqueci minha senha").

## 9. Limpeza

45. Depois de aprovado, remova os dados de teste:
    - inative C, S e "Closer Teste" (ou exclua quem não tem histórico);
    - encerre as metas de teste;
    - desative o "Cliente Teste".
