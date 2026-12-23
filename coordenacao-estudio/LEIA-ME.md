# Autorização da coordenação automática, dentro da conversa do Estúdio

D7 e D8, 23/12/2026. Versão única: junta a tela do D7 e a porta do D8 (ramo `claude/d8-autorizacao-coordenacao` @56d777e). Laboratório: sem PR, sem merge, sem publicação. Base: main 9c1c9fe (com a PIL-03, que não foi tocada). Contrato: D4 **7935869**.

- **Cartão da proposta**, junto da resposta da Joana: ordens, custo, validade, prazo e número do ato; tarefas por desenvolvedor, com o andamento; histórico dos atos. Os botões ficam presos embaixo enquanto o cartão está na tela.
- **Folha de decisão**, com o texto e os limites lado a lado no tablet deitado: autorizar e complementar (assinatura), recusar e suspender (sem assinatura) e interromper a publicação (assinatura).
- **Faixa** acima da conversa, com o que espera o Renato e o botão **Suspender**, à vista em qualquer ponto da conversa enquanto uma autorização vale.

No `index.html` entram três linhas, com a porta em `data-ligado="0"`: [CONTRATO-D8.md](CONTRATO-D8.md).

## Ligar e desligar

Ligar é trocar para `data-ligado="1"`, só com o servidor do D4 instalado e a ordem do Renato. Voltar é `"0"`, ou tirar as três linhas.
Desligar a tela **não suspende** uma autorização em vigor: suspenda antes, ou use `config.d4_coordenacao.ligado = false` no servidor.

## Para o D4 integrar

1. Juntar este ramo com `claude/d4-definitiva-d3`. Há conflito em quatro arquivos: `custodia/conferir.mjs`, `docs/acionamento/dev1-rotina.md`, `homologacao.html` e `index.html`. São os mesmos que o D4 já tem com o main. Em `index.html` vale a versão deste ramo.
2. Incluir `vence_em` na resposta de `/ordens`.
3. Se um dos quatro módulos de `contrato-d4/` mudar, copiar de novo e trocar o commit em N-01 e em `rodar.sh`.

## Limites

- A faixa só aparece na conversa do projeto e acompanha as 12 conversas mais recentes da tela.
- Com mais de uma autorização valendo, suspende-se no cartão de cada uma.
- Suspender não recolhe ordem que já saiu. A tela mostra quais são.
- Se a primeira leitura de uma conversa responder 503, 403 ou 404, nada aparece e a tela tenta de novo a cada minuto.
- A leitura é a cada 20 s. Se algo mudar nesse intervalo, o servidor recusa a assinatura e a tela pede para reler.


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
| Galaxy Tab deitado (1205 × 753, 1280 × 800 e 1280 × 672), com teclado; Suspender sempre à vista | T-12 |
| Porta do D8 com a passkey do navegador, inclusive no complemento; desligada, nada muda | D-00 a D-06 |
| Servidor falha: cartão e Suspender ficam, com aviso e hora da última leitura; volta sozinho (parecer do D3, T-1 e T-2) | T-13, T-14 |
| Antes de assinar, limite só do texto assinado (parecer do D3, T-3) | T-15 |
| Interrupção assinada da publicação | I-01 a I-03 |

## Testes

```bash
bash testes/coordenacao-estudio/rodar.sh       # regras e tela contra a rota, o SQL, o coordenador e a Central do D4, em banco descartável
MUTACOES=1 bash testes/coordenacao-estudio/rodar.sh       # 23 defeitos plantados: os testes têm de reprovar cada um
RETRATO=1 bash testes/coordenacao-estudio/rodar.sh N-    # grava de novo o retrato das respostas do D4
node coordenacao-estudio/previa/gerar-previa.mjs /tmp/previa-nova
PREVIA=/tmp/previa-nova node --test testes/coordenacao-estudio/previa.test.mjs
```

A passkey dos testes é gerada na hora. Assinatura real e tablet físico não foram testados.
