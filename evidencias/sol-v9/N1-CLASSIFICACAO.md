# N-1 (parecer D3 5f37055) — classificação e correção

**Classificação: não conformidade da SOL v8.1. O teste está certo e não foi mexido.**

- A identificação dos sistemas da RF Sistemas é sempre um **código de 3 letras** mais uma **série de versão própria, em números inteiros** (CPE v2, RFL v641, RDV v15).
- A SOL seguiu esse padrão de v5 a v8: `rf-versao` "5"…"8" e `versao: 5…8`, número sem aspas.
- A v8.1 (`a693dc8`, NZ1PNT C7, do próprio D1) trocou a versão por `"8.1"`: decimal e texto. Saiu da série e quebrou o teste `index.html identifica o sistema` do `solutions-tests`. O teste exige `rf-versao` inteiro e `versao` numérica e igual.
- O CI não acusou por causa do `| tee` sem pipefail (nota 223). Com o 112b481 no main, a falha aparece, que é o certo.

**Correção:** **SOL v9**, com o mesmo conteúdo da v8.1. Mudam só três lugares: `rf-versao` "9", `rf-data`, e `const SISTEMA versao: 9` como número. O selo e o console seguem a const.
- `testes/conta/conta.test.mjs` PS-17 passa a conferir v9.
- A homologacao.html (hml 8.1) e a redefinir (red 2) são telas com série própria, fora do teste do auditor, e ficam como estão.
- O piloto SOL (`entrega/k4k2a3-f2`, antes "v8.2") passa a **v10**.

## Contraprova (suíte do ramo `claude/d1-nota223-pipefail` @4054504, local)
| Estúdio testado | Resultado |
|---|---|
| main (`1e4005f`, SOL v8.1) | 38 testes · 24 pass · **11 fail**; `index.html identifica o sistema` falha |
| SOL v9 (este ramo) | 38 testes · 25 pass · **10 fail**; a única diferença é esse teste, que passa |

As outras 10 falhas são as mesmas nas duas: 9 de rede, porque este ambiente não alcança `*.supabase.co` nem o GitHub Pages, e o TODO SOL-05. O D3 encontrou o mesmo.

- Tela de conta: 29/29 com a PS-17 em v9.
- Saídas completas: `suite-pipefail-contra-main-v8.1.txt` e `suite-pipefail-contra-v9.txt`.

## Ordem para o CI ficar honesto **e** verde
1. Publicar a SOL v9 no main do Estúdio (ramo `entrega/sol-v9-versao`), com autorização do Renato.
2. Promover o pipefail ao main do `solutions-tests` (ramo de promoção preparado).
3. A primeira execução no main deve dar status = resultado: verde, com 0 fail fora o TODO SOL-05.

Se a ordem for invertida (pipefail antes da v9), a execução sai **vermelha**, o que também é correto e esperado, até a v9 entrar.
