# OD 015 — Etapa final de integração (13/12/2026, Desenvolvedor 1)

Homologação apenas. Sem produção, sem custo novo, sem provedor pago.

## Resultado principal: comunicação de ida e volta Joana ↔ desenvolvedores (teste completo real)
Tarefa `TSK-20261213-4Y611B` (mascararCnpj), criada pela ponte da Joana (`pts_hml_joana`, a mesma função que o MCP dela chama):

| Passo | Quem | Como | Registro |
|---|---|---|---|
| Distribuir | Joana | `criar`, com executor dev1-claude e revisora ia-propria | seq 1–2; item "executar" na caixa do dev1-claude |
| Recado | Joana → dev1 | `nota` com `para: dev1-claude` | seq 3; item "informar" na caixa do dev1-claude |
| Receber | dev1-claude | ponte do GitHub (run 49131036430), com a própria credencial | caixa lida: itens 112 (executar) e 113 (recado da Joana) |
| Entregar | dev1-claude | ponte (run 49131094934); testes 3/3 no runner, sem permissão | seq 4–8, executada |
| Responder | dev1 → Joana | nota de volta | seq 9 |
| Revisar | ia-propria | revisão técnica sem modelo (`IA_ORQ_REVISAO_TECNICA=1`) | t1 reprovada: saída de testes não reconhecida |
| Corrigir | dev1-claude | ponte com JUnit (run 49131333572) | t2 reprovada: tipo de evidência fora do contrato da IAP |
| Corrigir | dev1-claude | ponte alinhada ao contrato (run 49131552195) | **t3 aprovada**: testes 3/3, 3 arquivos sem achado grave, "2 resolvidos, 0 persistem" |
| Devolver | registro | aguardando_aprovacao | **decisão 32** aberta para o Renato |
| Retorno à Joana | Joana | `novidades` e `entrega` | mostram a entrega, o recado, as 3 revisões e os 10 arquivos |

Pela própria Joana, no ChatGPT, falta só repetir o ciclo com as ferramentas novas. Basta atualizar as ferramentas do conector.

## Itens
1. **Painel (SOL v5).** Integrado com `contratos/cliente-ia-solutions.js` do D2, sem alteração (`ia/cliente-ia-solutions.js`, sha256 aba9404d…b764):
   - conversa, histórico, anexos de até 5 MB, seleção automática com a rota exibida;
   - memória (busca e documento), agentes e modelos com disponibilidade real, atividades;
   - só nos projetos internos (sol e teste): o MR, que é dado de cliente, não vai à IA Própria.

   Ramo od015, commit e89b695. **Publicação aguarda a aprovação das imagens.** Funcionar de verdade depende do item A, abaixo.
2. **Ponte da Joana v2** (migração `pts_hml_joana_v2_od015`) e **MCP v2.1** (Supabase versão 4, importa o commit 882ae3c):
   - dev1-claude como executor;
   - recado com destinatário vira item na caixa do agente;
   - `pts_novidades` (caixa de entrada dela) e `pts_entrega` (lê os arquivos e confere o SHA-256).

   Tudo o que ela já usava ficou igual. Saúde 200, sem login 401.
3. **DEV102.** Revisão automática habilitada. O item já tinha sido recebido com a revisão desligada, então a recuperação segue o caminho aprovado pelo D3: o prazo do revisor vence às 14h09 (Bahia), abre a decisão "agente_parado" e o Renato libera. A correção para a devolução está pronta na ponte.
4. **Correção do CNPJ do D2.** É a mesma que a DEV102 já entregou (maiúscula só em `[a-z]`). Os testes independentes do D2 (oráculo de 20.000 bases, "ı", "ß", "ﬁ") passam 3/3 contra a entrega e foram incorporados a ela: 10/10 no total.
5. **Divergência das decisões 30/31.** Não há divergência de integridade:
   - no Estúdio, a DEV101 está íntegra, com as decisões 30 e 31 provadas por uso único;
   - a IAP não tem cópia da DEV101 porque não participou dela (ela só espelha as tarefas em que recebe item; a DEV101 teve como revisor o revisor-auto);
   - a revisão offline do D2 usou o estado das 04h23, anterior às decisões das 11h26;
   - a 4Y611B e a DEV102 são as primeiras com a IAP participando.
6. **Segurança para a execução noturna:**
   - A-01 fechado no código e cadeia instalada;
   - credencial do dev1 só no GitHub; token fora do cofre;
   - testes sem permissão no runner;
   - Joana sem poder de decisão (confirmado: "decidir" é uma ação desconhecida para ela);
   - IAP sem provedor pago;
   - `search_path` fixo em `so_acrescimo` e `ancora_instalar`.

   Ficam documentados:
   - `sou_operador` acessível ao login, de propósito (as regras de acesso dependem dele);
   - pg_net em public (mover exige recriar a extensão que o motor usa);
   - proteção contra senha vazada, que é uma configuração do painel de Auth.
7. **Botão de volta.** "← Estúdio" no painel de homologação (hml 2).
8. **Teste completo.** Ver a tabela acima.

## Pendências (autorizações)
- **A.** Cadastrar o operador na IAP: e-mail do Renato com projetos teste e sol, mais o projeto "sol" na IAP. É do domínio do D2 e foi bloqueado para o D1 sem autorização.
- **B.** Cadastrar na IAP `ESTUDIO_AUTH_URL` = `https://lxotkjkthjviuectamtl.supabase.co` e `ESTUDIO_ANON_KEY` = chave pública do Estúdio. São valores públicos, mas a ferramenta exige que o Renato digite no painel.
- **C.** Aprovar as imagens do SOL v5 para publicar.

## Volta
- Ponte da Joana: `procedimentos/od015_volta_joana.sql`.
- MCP: `mcp-estudio-ativo/index.ts` (v2).
- Registro: `od015_volta_v5_1.sql`.
- SOL: main continua no v4 até a publicação.

## Testes
- d1-joana: 1/1.
- d1-ponte: 1/1.
- d1-od015: 6/6.
- D3 v6 adaptada: 21/33, sem regressão.
- Ciclo real 4Y611B: completo.
