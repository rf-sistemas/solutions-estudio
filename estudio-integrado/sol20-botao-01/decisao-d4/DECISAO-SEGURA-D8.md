# Decisão segura do D8 pelo contrato do D4 (DECISAO-MAESTRO/1)

Ordem da Joana de 22/12, 13:21Z, "Integração ponta a ponta":
- base `e355cfe`;
- contrato do D4 `825bd24` (`decisao-segura-d4/CONTRATO-D8.md`);
- parecer do D3 `9b43b2c` (falhas CA);
- tela congelada do D7 `83f6ccd`.

Escopo e limites:
- Só laboratório, com dados fictícios.
- Sem HML, merge, implantação ou despesa.
- Nenhum arquivo do D1, D4 ou D7 foi alterado. Os três são lidos dos commits fixados (worktree ou `git show`).

## 1. Situação da ordem anterior sobre as falhas CA

Nenhuma ordem anterior sobre as falhas CA chegou ao D8. Não havia commit do D8 depois de `e355cfe`.

Reaproveitei o seguinte:
- o parecer e a suíte CONTRATO-ALVO/1 do D3 (`9b43b2c`), sem copiar;
- o contrato e o cliente do D4 (`825bd24`);
- o piloto e o adaptador da prévia do D8 (`e355cfe`).

## 2. Como o contrato do D4 entra

| Peça | Arquivo | O que faz |
|---|---|---|
| Central do D4 no laboratório | `decisao-d4/central-d4-lab.mjs` + `bin/central-d4.sh` | Roda o código real do D4 (`pts-hml`, SQL do `decisao-segura-d4`) em Node, sobre um Postgres 16 descartável montado pelo próprio `testes/base.sh` do D4. O D4 fica num worktree destacado de `825bd24`. O GitHub vira os repositórios git locais do laboratório. A sessão e a passkey do Renato são as fictícias do D4. |
| Porta de decisão | `portas/decisao-d4.mjs` | Cria a tarefa do D4 e espelha nela as ordens concluídas, com ENTREGA e PARECER. Expõe `apresentar`, `decidir`, `conferir` e `situacao`. `linhas()` traduz as decisões para o formato que o Maestro do D1 lê (FS-9). Não grava nada por conta própria: `registrar()` recusa. |
| Fluxo | `fluxo.mjs` (D8-SOL20-FLUXO/2) | `apresentar(demanda)` e `decidir(…)` passam pela Central e conferem tudo de novo antes. `publicar(demanda)` é um passo separado. `reconciliar()` roda a cada passo. |
| Tela do D7 | `adaptador-previa/adaptador-navegador.js` (`?decidir=1`) + `servidor-lab.mjs` | No modo de decisão do laboratório, `enviar()` monta o corpo com o **cliente do D4** (`cliente/decisao-cliente.mjs`, servido do commit dele) sobre as telas que a página mostrou. O padrão continua só leitura. |

O sha256 da tela que o D8 gera do commit é o mesmo da Central (`312dec34…`). O D8 segue a regra do contrato (§7.3): estilos embutidos e a quebra de linha final do CSS mantida.

## 3. Falhas CA na camada do D8

| CA | O que estava errado | O que o D8 faz agora | Prova |
|---|---|---|---|
| CA-1 | Decidir, encerrar e publicar sem reler a ponta do ramo | Antes de apresentar, decidir e publicar, `conferirTudo()` relê os pontos abaixo. A cada passo, o D8 pede `conferir` à Central, e a aprovação que caiu derruba a autorização, avisa o Renato e marca o pedido `aprovacao_invalidada`. | D-03, ALT-1/2/3/5, PUB-6 |
| CA-3 | O servidor não relia antes da aprovação | A Central do D4 relê o GitHub. O D8 também confere antes de enviar. | D-03, PRV-1..5, ALT-2 |
| CA-4 | `conferirNoServidor` aceitava leitura forjada | O servidor relê a demanda pelo código e compara demanda, versão anterior, propostas (com o HTML), pedido e parecer. Também recusa leitura com mais de 10 minutos. | D-07; especifico do D3: V-1..V-8 recusadas (V-3, V-4 e V-5 passavam no portão do D3) |
| CA-6 | A trava expirava em 2 min com o processo vivo | A trava leva pid, máquina e ficha e é renovada a cada 20 s. Só é tomada se o dono morreu (mesma máquina) ou se ficou 2 min sem renovar (outra máquina). Só o dono a apaga. | D-06, REC-3/4 |
| CA-7 | `index.lock` de processo morto travava o git | Cada tentativa do desenvolvedor e do auditor usa uma pasta nova, apagada no fim. | D-06, REC-6 |
| CA-8 | O mesmo pedido com outra identificação, depois de 15 min, virava 2 ordens | O mesmo texto com o pedido aberto, depois de 10 min, **pergunta** ao Renato se é um pedido novo. Só abre outro com `confirmarNovo`. | D-05, DUP-4 |
| CA-9 | A mesma identificação com outro texto era descartada em silêncio | Vira conflito guardado, com evento `mensagem_conflitante` e aviso à Joana. Nada é criado nem descartado. | D-05, DUP-5 |
| CA-10 | Aprovar e depois rejeitar deixava as duas valendo | Uma decisão por versão: a contrária é recusada (para mudar, só numa versão nova). A mesma decisão repetida responde "repetida". | D-01, ALT-5 |

O D8 confere de novo, antes de apresentar, decidir e publicar:
- o commit da última entrega e a ponta do ramo;
- o manifesto e o sha256 das imagens da prévia;
- a conclusão APROVADO do parecer, para aquela ordem e commit;
- o arquivo do parecer, pelo sha256 registrado.

## 4. Itens 4, 5 e 6 da ordem

- **Item 4: alteração posterior invalida.**
  - Commit novo depois da aprovação: a Central responde "o código mudou". O D8 derruba a aprovação e a autorização, recusa publicar, e a tela recusa a leitura.
  - Prévia guardada alterada: o D8 recusa antes de chegar à Central.
  - Parecer alterado ou sumido: o D8 recusa antes de chegar à Central.
- **Item 5: recuperação sem duplicar nem perder.**
  - Se a queda acontece entre o 201 da Central e o registro no D8, o clique repetido com a mesma chave recebe "repetida" (1 decisão só).
  - Se ninguém clica de novo, o próximo ciclo encontra a decisão na Central e a **recupera** (evento `decisao_recuperada`), sem decidir de novo.
  - As mensagens de CA-8 e CA-9 não se perdem: ficam guardadas e avisadas.
- **Item 6: autorização não é publicação.**
  - A Central grava a autorização com o nome `publicada`. O D8 traduz para `autorizada` (`RESULTADO_D8`), e a tela mostra "Autorizada".
  - O aviso diz "Isso não é a publicação".
  - `publicacoes` continua vazio até o passo separado `publicar()`, que confere tudo de novo e só então registra uma publicação **simulada**. Repetir não cria outra.

## 5. Resultados

| Conjunto | Resultado | Onde |
|---|---|---|
| Decisão segura D-01..D-07 (Central D4 + tela D7) | **7/7** | `saidas/sol20-botao-01/decisao-d4/testes-decisao-d4.txt` |
| Suíte CONTRATO-ALVO/1 do D3, 37 regras | **31 OK**, todas as do D8. FALHA: PRJ-1 e PRJ-3 (CA-5, D1). SEM PROVA: PRJ-4, PRJ-5 (sem projeto no Maestro do D1), ALT-4 (o Maestro do D1 não refaz a proposta pelo ajuste) e SEG-3 (Central simulada, sem quem conclui) | `…/suite-d3/suite-d3.txt` |
| Especifico `d8-conferencia.mjs` do D3 | V-1..V-8 recusadas, V-11 aceita. "8 diferenças" em relação ao parecer, que registrou ACEITA no `e355cfe` | `…/suite-d3/d8-conferencia.txt` |
| Contraprova (regra desligada → o teste falha) | 21 regras: 14 anteriores e 7 novas (CA-4, CA-6, CA-9, CA-10, itens 4, 5 e 6) | `…/contraprova.txt` |
| Regressão: piloto 26/26 e prévia 8/8 | Passam. P-04 agora recusa pela releitura do servidor | `rodar.sh`, `rodar.sh --previa` |
| D4 `825bd24`, testes dele aqui | 36/36 e REV-1..7 OK (ambiente conferido) | — |

## 6. Como rodar (da raiz do repositório)

```bash
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --decisao [pasta]                  # D-01..D-07 (~70 s)
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --contraprova-decisao              # contraprova com as regras da decisão
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --suite-d3 <solutions-tests@9b43b2c> [pasta]
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --demo-decisao <pasta do --decisao>   # demonstracao-decisao.html/.md
```

## 7. Limites e ressalvas

O que é real e o que é simulado:
- **Real no laboratório:** a Central do D4 (código e SQL de `825bd24`), o Maestro do D1 `040253f` e a tela do D7 `83f6ccd`.
- **Fictício ou simulado:** passkey, sessão do Renato, GitHub (git local), Joana, desenvolvedor, auditor, Central de ordens e a publicação.
- A Central do D4 roda em Node, não em Deno.

Partes que não são do D8:
- **CA-5, PRJ-1 e PRJ-3:** projeto e repositório na ordem e no Maestro.
- **ALT-4:** o Maestro refazer a proposta pelo ajuste.
- **CA-1 do lado do D1:** a demanda "encerrada" no Maestro não reabre quando a aprovação cai. O D8 marca e avisa, mas o estado do Maestro continua encerrado.

Na Central do D4, `conferir` responde `vigente:false` mas **não regrava** a linha: `situacao` continua mostrando `vigente:true` até alguém conferir. Por isso o D8 confere a cada passo e não confia só na `situacao`.

Joana RC2: ver `../../canal-d4/integracao-d1d4d7/ACEITE-RC2-D8.md` (aceite com 4 ressalvas).
