# V-2 · recuperar a conversa pelo servidor ao trocar de dispositivo

Parecer do D3 `d9f3e1f`, ordem do Renato de 26/12/2026. Laboratório: nada implantado, nada gasto. Base: `main` `c91f753`.

## Causa
A conversa aberta era lembrada só no navegador. Em outro aparelho, a primeira mensagem abria outro pedido, com outra demanda, e perdia o vínculo com o pedido em andamento.

Na demanda visual havia um efeito pior, que o parecer não cita: o servidor devolvia o protocolo certo, mas o texto da mensagem do segundo aparelho não era gravado.

## O que muda (só `adaptador/canal-joana-d4.mjs`)
Sem conversa lembrada no aparelho, o adaptador pergunta ao servidor (`meus_pedidos`, que só traz os pedidos do próprio login).

| Situação | Comportamento |
|---|---|
| Uma conversa no projeto | A mensagem entra nela |
| Várias conversas | Entra na que recebeu a última mensagem **da pessoa** |
| Demanda visual | Entra na conversa da mesma demanda e revisão, e o texto fica gravado |
| "+ Nova" já tocado neste aparelho | Abre conversa nova, como antes |
| Aparelho que já lembra uma conversa | Continua nela, sem consulta |
| Servidor sem resposta | Nada é aberto. A mensagem fica guardada e o reenvio usa a mesma chave |
| Conversa recuperada recusa a mensagem (403 ou 404) | A recusa aparece e a próxima mensagem abre outro pedido |

**Diferença para a sugestão do D3.** Ela usava a conversa criada por último. Aqui vale a última em que a pessoa escreveu: com um pedido aberto por engano no celular e o trabalho seguindo no computador, a criada por último seria a errada.

Banco, rota, página e encaixe não mudam. A volta é o arquivo anterior.

## Alinhamento com o D1
1. **A parte de banco já foi entregue pelo D1** em `bb3aecb` (`sql/retorno_vetos.sql`): "prossiga com o pedido da mensagem N" vindo de outra conversa solta o ciclo só com o mesmo titular, o mesmo projeto e o número certo. Continua necessária para conversas que já foram separadas e para quem toca "+ Nova".
2. **Testado junto.** `bb3aecb` com esta entrega: junção sem conflito, 34 de 34 na suíte do D1 (com os IV-4 e a RA-5), 17 de 17 no adaptador e 2 de 2 nos dois navegadores. Nenhum arquivo é tocado pelos dois.
   **Commit único:** ramo `claude/d4-v2-integrada-d1`, junção de `bb3aecb` com esta entrega. O delta do D4 é `bb3aecb..` esse ramo. Continuidade de ponta a ponta em `testes/joana/v2-continuidade/` (5 de 5): pedido no computador, ciclo em espera, "prossiga" no celular, auditoria emitida uma vez. Sem a tela do D4 passam 2 de 5; sem o banco do D1, 4 de 5.
3. **Não aplicar a âncora do adaptador citada no LEIA-ME do D1** (trecho `D-1` do `sugestao/aplicar.mjs`): esta entrega a substitui. As duas partes são independentes e qualquer uma pode entrar primeiro.
4. **Teste C-06 de `testes/joana/consolidada.test.mjs`** supõe que página nova abre conversa nova. Proposta de uma linha, antes do envio dele: `await p.click("#btNova"); await p.waitForTimeout(20);`. O arquivo é do D1 e não foi alterado aqui.

## Para o D7
O C-06 mostrou um comportamento da tela que já existia: em página recém-aberta que continua uma conversa, o aviso "Joana está digitando…" não aparece; a resposta aparece normalmente. Foi reproduzido na `main`, sem esta entrega, recarregando a página. O Realtime desse teste é simulado, e a correção `7ed9025` do D8 não muda o resultado nele.

## Provas
| Prova | Antes | Com a correção |
|---|---|---|
| IV-4d e IV-4e do D3, sem alteração | 1 de 2 (parecer) | 2 de 2 |
| Banco e rota reais (`testes/v2-dispositivo.test.mjs`) | 2 de 6 | 6 de 6 |
| Página real em dois navegadores (`testes/joana/v2-dois-aparelhos.test.mjs`) | 0 de 2 | 2 de 2 |
| Regras e falhas (`testes/joana/v2-troca-dispositivo.test.mjs`) | – | 12 de 12 |
| Defeitos plantados na correção | – | 14 de 14 percebidos |
| Suíte do D4 no banco `d4` (com os testes novos) | – | 181 de 181 |
| Conjunto do D1 (`consolidada`) | 12 de 12 | 11 de 12; 12 de 12 com a linha do item 4 |
| Página do D7 (`nova-conversa`, `conversa-limpa`, `historico-caixa`) | – | sem falha |

**Testes antigos do D4 ajustados.** E07 esperava duas mensagens na conversa da demanda visual e fixava a perda do texto; agora espera três. X01, X02 e I03 precisam de pedido novo e passaram a marcar "+ Nova".

`rc3-pts` e `rc5-consolidacao` têm quatro falhas que já existem na `main` (comparam a árvore com candidatas antigas) e continuam iguais.

## Limites
- Um aparelho que já tem conversa lembrada segue nela, mesmo que a pessoa tenha aberto outra em outro aparelho. É a regra atual das abas.
- Conversas já separadas não são unidas.
- As rodadas da suíte do D4 sobre a candidata v16 do D1 não foram repetidas: o banco não mudou.
- Aparelhos físicos e o HML não foram usados; os dois aparelhos são navegadores separados no laboratório.

## Reproduzir
`node --test testes/joana/v2-troca-dispositivo.test.mjs` e `node --test --test-concurrency=1 testes/joana/v2-dois-aparelhos.test.mjs`.
O de banco usa a bancada do D4: num worktree de `1b25853`, copiar por cima `sql`, `nucleo`, `rota`, `adaptador` e `testes` desta pasta e rodar `testes/rodar.sh`.
