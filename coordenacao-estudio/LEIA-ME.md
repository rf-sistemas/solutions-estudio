# Autorização da coordenação automática, dentro da conversa do Estúdio

D7 e D8, 23/12/2026. Versão única: junta a tela do D7 e a porta do D8 (ramo `claude/d8-porta-interromper` @952657c). Laboratório: sem PR, sem merge, sem publicação. Base: main 9c1c9fe (com a PIL-03, que não foi tocada). Contrato: D4 **e1ea322** (ramo `claude/d4-interromper`).

- **Cartão da proposta**, junto da resposta da Joana: ordens, custo, validade, prazo e número do ato; tarefas por desenvolvedor, com o andamento; histórico dos atos. Os botões ficam presos embaixo enquanto o cartão está na tela.
- **Folha de decisão**, com o texto e os limites lado a lado no tablet deitado: autorizar e complementar (assinatura), recusar e suspender (sem assinatura), interromper uma ordem em andamento e interromper a publicação (assinatura).
- **Faixa** acima da conversa, com o que espera o Renato e o botão **Suspender**, à vista em qualquer ponto da conversa enquanto uma autorização vale.

| Botão | O que para | O que segue | Assinatura |
|---|---|---|---|
| **Suspender** | as próximas ordens da proposta | a ordem que já saiu | não; voltar pede assinatura |
| **Interromper ordem em andamento**, em cada ordem aberta | só aquela ordem, pelo `cancelar` da Central | as outras ordens e a autorização; o que já foi enviado não é apagado | passkey |

O botão aparece quando a rota informa `pode_interromper: true`, também com a coordenação desligada, suspensa ou vencida. Decisão confirmada pelo servidor aparece na hora, mesmo que a leitura seguinte falhe (T-4 do parecer do D3).

**Depois do parecer visual do D6 (25/12/2026):** com ordem em andamento, a faixa diz **Ver ordem** e leva direto a ela, com o título da tarefa e o botão à vista; com mais de uma, cada toque leva à seguinte, também com a proposta suspensa (A1). A folha e o cartão dizem que o agente para no próximo contato com a Central, não no instante da assinatura (A2). Ao interromper ou voltar, a ordem fica no mesmo lugar da tela, mesmo com mensagem nova, até o próximo gesto da pessoa (A3).

No `index.html` entram três linhas, com a porta em `data-ligado="0"`: [CONTRATO-D8.md](CONTRATO-D8.md).

## Ligar e desligar

Ligar é trocar para `data-ligado="1"`, só com o servidor do D4 instalado e a ordem do Renato. Voltar é `"0"`, ou tirar as três linhas.
Desligar a tela **não suspende** uma autorização em vigor: suspenda antes, ou use `config.d4_coordenacao.ligado = false` no servidor.

## Para o D4 integrar

1. Juntar este ramo com o do servidor. No ramo do D4 que já contém o 1e72ede, só entram as mudanças desde ele. Com `claude/d4-definitiva-d3`: Há conflito em quatro arquivos: `custodia/conferir.mjs`, `docs/acionamento/dev1-rotina.md`, `homologacao.html` e `index.html`. São os mesmos que o D4 já tem com o main. Em `index.html` vale a versão deste ramo.
2. Se um dos cinco módulos de `contrato-d4/` mudar, copiar de novo e trocar o commit em `rodar.sh`.

## Limites

- A faixa só aparece na conversa do projeto e acompanha as 12 conversas mais recentes da tela.
- Com mais de uma autorização valendo, suspende-se no cartão de cada uma.
- Suspender não recolhe ordem que já saiu: a tela mostra quais são, e cada uma tem o seu botão de interromper.
- Ordem interrompida não volta sozinha. O agente para no próximo contato com a Central, não no instante do toque.
- Se a primeira leitura de uma conversa responder 503, 403 ou 404, nada aparece e a tela tenta de novo a cada minuto.
- A leitura é a cada 20 s. Se algo mudar nesse intervalo, o servidor recusa a assinatura e a tela pede para reler.


| Arquivo | Papel |
|---|---|
| `coordenacao.mjs`, `coordenacao.css` | a tela |
| `nucleo.mjs` | as regras, sem tela nem rede |
| `contrato-d4/` | cópia exata dos cinco módulos do D4 @e1ea322 |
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
| 13. Interromper uma ordem: texto mostrado é o assinado; 200, 201, 403, 409 e 503; não gasta ato; vale desligada, suspensa e vencida | T-17, T-18, T-19, N-08, D-07, D-08 |
| A1, A2 e A3 do parecer visual do D6, em 1205 × 753, 1280 × 800 e 1280 × 672 | T-20, T-21 |
| Galaxy Tab deitado (1205 × 753, 1280 × 800 e 1280 × 672), com teclado; Suspender sempre à vista | T-12 |
| Porta do D8 com a passkey do navegador, inclusive no complemento; desligada, nada muda | D-00 a D-08 |
| Servidor falha: cartão e Suspender ficam, com aviso e hora da última leitura; volta sozinho (parecer do D3, T-1 e T-2) | T-13, T-14 |
| Decisão confirmada e leitura seguinte com falha (parecer do D3, T-4) | T-16 |
| Antes de assinar, limite só do texto assinado (parecer do D3, T-3) | T-15 |
| Interrupção assinada da publicação | I-01 a I-03 |

## Testes

```bash
bash testes/coordenacao-estudio/rodar.sh       # regras e tela contra a rota, o SQL, o coordenador e a Central do D4, em banco descartável
MUTACOES=1 bash testes/coordenacao-estudio/rodar.sh       # 36 defeitos plantados: os testes têm de reprovar cada um
RETRATO=1 bash testes/coordenacao-estudio/rodar.sh N-    # grava de novo o retrato das respostas do D4
node coordenacao-estudio/previa/gerar-previa.mjs /tmp/previa-nova
PREVIA=/tmp/previa-nova node --test testes/coordenacao-estudio/previa.test.mjs
```

A passkey dos testes é gerada na hora. Assinatura real e tablet físico não foram testados.
