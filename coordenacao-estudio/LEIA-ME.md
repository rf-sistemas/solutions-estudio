# Autorização da coordenação automática, dentro da conversa do Estúdio

D7, 23/12/2026. Laboratório: sem PR, sem merge, sem publicação. Base: main 9c1c9fe (com a PIL-03, que não foi tocada). Contrato: D4 **7935869**.

- **Cartão da proposta**, junto da resposta da Joana: ordens, custo, validade, prazo e número do ato; tarefas por desenvolvedor, com o andamento; histórico dos atos. Os botões ficam presos embaixo enquanto o cartão está na tela.
- **Folha de decisão**, com o texto e os limites lado a lado no tablet deitado: autorizar e complementar (assinatura), recusar e suspender (sem assinatura) e interromper a publicação (assinatura).
- **Faixa** acima da conversa, com o que espera o Renato.

No `index.html` entram só duas linhas. Tudo fica desligado até o D8 entregar a porta: [CONTRATO-D8.md](CONTRATO-D8.md).

| Arquivo | Papel |
|---|---|
| `coordenacao.mjs`, `coordenacao.css` | a tela |
| `nucleo.mjs` | as regras, sem tela nem rede |
| `contrato-d4/` | cópia exata dos quatro módulos do D4 @7935869 |
| `previa/` | gerador da prévia e simulação; não é carregado pelo Estúdio |

## Contrato do D4 e onde está provado

| Regra do CONTRATO-TELA.md | Teste |
|---|---|
| 1. Texto inteiro, puro; nada escondido | T-01, T-06, T-11 |
| 2. Assinatura do texto mostrado; chave errada recusada | T-02 |
| 3. Botões por estado | T-01, T-04, T-05, N-04 |
| 4. Ordens e custo usados; parecer inválido nunca é "aprovado" | T-03, T-10, N-06 |
| 5. Erros 403, 409 e 503; desligada; queda de rede sem registro repetido | T-02, T-05, T-07, T-11, I-02, I-03 |
| 6. Janela é outra assinatura | T-03 |
| 7. Complemento com o resumo assinado | T-08, N-07 |
| 8. D3 pelo canal segregado é espera, não erro | T-10 |
| 9. Número do ato; tela antiga dá 409; relógio errado | T-02, T-04, T-09, T-11 |
| 10. Histórico dos atos | T-04 |
| 11. Aviso inteiro ao suspender | T-04 |
| 12. Auditoria a repetir pede complemento | N-07 |
| Galaxy Tab deitado (1280 × 800 e 1280 × 672), com teclado | T-12 |
| Interrupção assinada da publicação | I-01 a I-03 |

## Testes

```bash
bash testes/coordenacao-estudio/rodar.sh       # regras e tela contra a rota, o SQL, o coordenador e a Central do D4, em banco descartável
RETRATO=1 bash testes/coordenacao-estudio/rodar.sh N-    # grava de novo o retrato das respostas do D4
node coordenacao-estudio/previa/gerar-previa.mjs /tmp/previa-nova
PREVIA=/tmp/previa-nova node --test testes/coordenacao-estudio/previa.test.mjs
```

A passkey dos testes é gerada na hora. Assinatura real e tablet físico não foram testados.
