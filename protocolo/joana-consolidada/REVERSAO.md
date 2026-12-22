# Reversão: Joana consolidada

A volta é feita na ordem inversa da implantação. Nenhum passo apaga pedidos, eventos ou anexos.

| Passo | Volta | O que conferir |
|---|---|---|
| **Imediata** (qualquer momento) | `protocolo/joana-integral/v11/desativar-tst.sql`: desliga a integral e devolve as mensagens pendentes ao caminho anterior (ChatGPT) | `joana_memoria.config` com `ligada = false`; nenhuma chamada com lease |
| 5. Tela | republicar os 4 arquivos da main `4e078b9` (index.html, encaixe e os módulos do D4 da main) | SHA-256 iguais aos da main |
| 4. Rota | republicar a rota v4 que está no ar hoje (`estudio-joana`) | `POST /pedidos` sem `nova_conversa` dá 201. Com o campo dá 422, e a tela da main não manda o campo |
| 3. Função | republicar `joana-integral-tst` com os arquivos da v1.4 (`a34eacb`, `protocolo/joana-integral/v14/funcao/`) | SHA-256 iguais aos da v1.4, como na implantação de 21/12 |
| 2. Banco, D1 | `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55_volta.sql` | funções idênticas às da v1.4, byte a byte com ACL, como conferido no laboratório pelo md5 |
| 1. Banco, D4 | `joana-estudio-d4/sql/d4_joana_estudio_volta_v5_para_v4.sql` (roteiro `evolucao-v4-v5/ROTEIRO-V5.md`, passo 4). C-8 e C-9 ficam dentro das funções que essa volta reescreve | `00-conferir-antes-v5.sql` volta a dar o resultado anotado antes; mesma contagem de pedidos e eventos |

A reversão completa até a v1.1 continua possível, pelo roteiro de 21/12 (`claude/d1-canal-direto` no solutions-tests): voltas v1.4 → v1.3 → v1.2 e função `ebefe36`.

## RC3 (`claude/d1-joana-rc3`)

A RC3 mexe só na **tela** (passo 5). Banco, função e rota são os mesmos da RC2. Por isso, há duas voltas possíveis:

| Volta | Como | Conferir |
|---|---|---|
| **Para a RC2** | republicar os 5 arquivos da tela a partir de `a05bed8`: `index.html`, `paineis/estudio-joana-historico.js`, `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js`, `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs` | SHA-256 iguais aos de `a05bed8` |
| **Completa** | a tabela acima, na ordem: imediata, 5, 4, 3, 2, 1 | idem |

A pts-hml não entra em nenhuma das duas voltas. Ela não é publicada pela RC3, nem na ida nem na volta.

## RC4 (`claude/d1-joana-rc4`)

A RC4 também só mexe na **tela**. Os 7 arquivos estão em `SHA256SUMS-RC4`.

| Volta | Como | Conferir |
|---|---|---|
| **Para a RC3** | republicar os arquivos da tela a partir de `292f106` e **tirar** `paineis/estudio-envios.js` | SHA-256 iguais aos de `292f106` |
| **Desligar só o D7 novo** | tirar a linha `<script src="paineis/estudio-envios.js">` do `index.html`. A fila do D8 continua funcionando | o selo "Pendente" some; os envios continuam |
| **Completa** | a tabela do início, na ordem: imediata, 5, 4, 3, 2, 1 | idem |

A pts-hml não entra em nenhuma das voltas.

## RC5 (`claude/d1-joana-rc5`)

A RC5 é a RC4 mais a U17, que já está na main.

| Volta | Como | Conferir |
|---|---|---|
| **Para a RC4** | republicar a tela a partir de `7340534`. A U17 fica, porque está na main e é publicada por ela | `SHA256SUMS-RC4` confere |
| **Tirar a U17** | não é desta candidata: `git revert` do commit `571837b`, decisão do D7 e do Renato na main | — |
| **Completa** | a tabela do início | idem |

A pts-hml não entra em nenhuma das voltas.
