# 1º teste assistido pelo Galaxy Tab: Renato ↔ Joana no projeto `teste`

D8 · 21/12/2026. Dura cerca de 15 minutos. Ninguém digita senha nem token no chat: o Renato só faz login no Estúdio, no próprio tablet.
A conferência de cada passo é feita pelo log da função e por SELECT, só leitura.

## Antes (sem o Renato no tablet)
| # | Quem | O quê | Pronto? |
|---|---|---|---|
| A | D7, com decisão do Renato | Publicar a v15 com o canal: juntar o ramo da Joana (encaixe do D8 3589450, resolução em `../v15/`) e pôr `data-ligado="1"` com `data-pessoas="renato.couto"` | **não** (o site é a v15 sem o canal) |
| B | D8 ou D3 | `fumaca-sem-sessao.sh`: F3–F8 PASS | aguarda rede (ver relatório) |
| C | Joana | Confirmar que `estudio_caixa` está na lista do conector (reconectar se não estiver) | a confirmar |
| D | Renato e Joana | Combinar a hora (a Joana consulta a caixa quando é chamada) | a combinar |

Função, banco v4, bucket, projeto `teste`, cadastro assinado e MCP v17: **prontos** (`VALIDACAO-HML-ESTUDIO-JOANA.md`).

## No tablet
1. **Abrir o Estúdio.** No Galaxy Tab, abrir no Chrome `https://rf-sistemas.github.io/solutions-estudio/`. Se o Estúdio estiver instalado como app, usar o app.
   - Recarregar uma vez, para o app pegar a versão nova.
   - Fazer o login normal do Renato.
2. **Abrir o projeto.** Escolher o projeto **Projeto interno de teste do canal Joana** (`teste`) e abrir a **Conversa**. O seletor deve estar em **Automático**.
   - Esperado: o aviso "Joana · resposta agendada" e a Joana como disponível.
   - Conferência (log): a função registra `GET /estudio/v1/pedidos`, pessoa = uuid do Renato, **status 200** (= **F1**).
3. **Enviar o 1º pedido, só texto.** "Teste 1 do canal pelo Galaxy Tab: Joana, confirme que recebeu."
   - Esperado: o protocolo `DEM-2026….` aparece na conversa.
   - Conferência: 1 linha em `estudio_joana.pedidos`, origem Estúdio; 0 chamadas ao `estudio-motor` (log).
4. **Repetir e recarregar.** Tocar Enviar de novo e puxar para recarregar a página.
   - Esperado: continua **um** pedido.
5. **Joana lê e responde.** No conector: `estudio_caixa {desde:0}`, depois `estudio_pedido {protocolo}`, depois `estudio_responder {protocolo, texto:"Recebido pelo canal. Teste 1 confirmado."}`.
   - Esperado: uma resposta gravada, mesmo que ela repita o comando.
6. **A resposta chega.** O Renato fica na conversa (até 20 s) ou reabre o projeto.
   - Esperado: a bolha **"JOANA · COORDENAÇÃO · DEM-…"** aparece **uma vez**.
7. **Renato responde.** "Obrigado, encerrando o teste 1."
   - Esperado: a Joana vê no próximo `estudio_caixa`.
8. **Encerrar (D3, só leitura).** Rodar `06-conferir-encerramento.sql`.
   - Esperado: cadeia ok, `autorizacoes_motor` = 0, nenhuma chamada ao Motor.

**Não fazer neste teste:**
- anexar print ou áudio: sem a ciência, a Joana veria só o nome do arquivo;
- escolher "Motor";
- usar outro projeto.

## Se algo falhar
| Sintoma no tablet | Causa provável | Conferência (só leitura) |
|---|---|---|
| Não aparece "Joana · resposta agendada" | site sem o canal, ou cache do app | `sol-canal-joana.js` responde 200 no site? recarregar |
| "faça o login no Estúdio" / "sessão vencida" | token não chegou ou expirou | log da função: 401 |
| "pessoa desligada do Estúdio" | e-mail do login fora de `operadores` | log: 403, com a pessoa |
| "acesso suspenso" | o cadastro não bate com a chave fixada | já conferido: aceito |
| A resposta não aparece | a Joana usou `comentar_demanda` em vez de `estudio_responder`, ou ainda não respondeu | `estudio_joana.eventos` do protocolo |

Volta, se for preciso: `data-ligado="0"` (D7), `reverter.sh <ref> --confirmo` (D8), MCP anterior (D1). O banco fica como está; o Motor continua com a guarda.
