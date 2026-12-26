# D1 · janelas autônomas da Joana sobre a nativa r9.1 (TSK-20261217-G1EB1T, ORD-20261226-YMSH98AC)

**LABORATÓRIO, DESLIGADO.** Nada foi instalado, publicado, ligado ou aplicado; HML e piloto não foram lidos nem tocados. Este documento **não declara APTO**: o parecer é do D3. Substitui a integração `0671bb0`, que era sobre a r7.

## Resultado
- **F-1 corrigida e provada na rota real**, com o `index.ts` público rodando em Deno e o banco do D4.
- **F-2 corrigida no que é público:** roteiros, `tela.sh` e bases do D7 apontam para o `4c13164`, exigem versão distinta e dizem que o Lote 1 já está aplicado.
- **Encaixe refeito sobre a r9.1**, sem mudar a r9.1.
- **Falta** a função real da Central (v2.14-d3), que está no `solutions-tests`, privado. Esta rotina não tem o clone e não tentou acessá-lo. Sem ela, o canal direto do D3 e a tela contra a função montada **não foram testados**.

## O que entra
| Peça | Origem | Mudança neste ramo |
|---|---|---|
| `janelas-delegadas-d4/` | D4 `4c13164` | F-1 em `painel/capacidade-painel.patch`; PN-03 em `testes/painel.test.mjs`; somas. SQL, cliente e o resto iguais byte a byte |
| `adaptadores-d4-d8/` | D7 `0fe4ae2` | F-2: roteiros e testes (lista abaixo). Nada do que se instala mudou |
| `assinatura-delegacao/` e os testes dela | D7 `97f9eaa` | nenhuma |
| `integracao-janelas-joana/` | D1 | refeita para a r9.1 |

Bases: `main` `e719b2b`; nativa r9.1 `919bde4`, lida do git pelos testes.

## F-1: rota `janelas-joana/limitar`
Antes, a rota escolhia seis campos e descartava o resto em silêncio. `restaurar` nunca chegava ao banco, e `{janela: 1, limite_dia: 3}` era aceito como se só tivesse `janela`.

| Corpo | Antes | Agora |
|---|---|---|
| `{"restaurar": true}` | 422 | 200, volta ao assinado |
| campo nulo ou desconhecido, junto de campo válido | 200 | 422, nada muda |
| campo nulo ou desconhecido, sozinho | 422 | 422 |
| corpo que não é objeto | não testado | 422 |
| `origem` e `humano` no corpo | ignorados; valem os do login | igual |

A recusa acontece na rota e de novo no banco. As outras operações não mudaram (RR-05).

**Diferença para o D3 conferir:** `ord` em `limitar` era descartado em silêncio; agora é campo desconhecido e dá 422. O PN-03 do D4 esperava o descarte e foi ajustado. O `cliente/delegacao.mjs` do D4 ainda descarta `ord`; não mexi nele, e a tela não usa essa operação.

## F-2: roteiro e testes do D7
- `tela.sh`, `delegadas.sh`, `canal-d3.sh` e `base.sh` usam o `4c13164`.
- `tela.sh` parava com o `4c13164`, porque exigia o cliente idêntico ao da tela, e o D4 mudou nele o transporte. Agora `texto-assinado.mjs` exige que **o texto assinado** seja igual, e recusa se não for.
- `D7_VERSAO=jj2` faz `tela.sh` recusar função com a versão antiga.
- JN-17 passa a **exigir** que a ordem que esperou saia sozinha.
- `D7_SO_BANCO=1` roda o que não depende do repositório privado.
- `ROTEIRO.md` e `ROTEIRO-TABLET.md`: base nova e Lote 1 já aplicado, não reaplicar.

**F-3 (baixo):** o texto do parecer não está ao alcance desta rotina (a tarefa responde 404 pela ponte), e a ordem não o descreve. Só registro que ele existe; não sei o que diz e nada foi mudado por ele. **Falta o D3 ou a Joana mandar o texto** para ser documentado.

## Encaixe na nativa r9.1 (`nativa/nativa-r9-1.patch` + `nativa/janelas.mjs`)
Dois dos trechos do patch da r7 não entravam na r9.1. O que foi mantido:

| Guarda | Como ficou | Prova |
|---|---|---|
| C-9, `login_mcp` vazio | o encaixe não lê nem grava essa chave | JR-17, PF-01, PF-04, PF-10 |
| `encaminhar_login` | sem o vínculo nada é emitido, mesmo com delegação | JR-17, VL-01 a 05 |
| I-1 e I-2, condição | pedido condicionado não abre janela nem emite; "sim" não basta | JR-15, JR-16 |
| Veto e suspensão | comando de janela só depois da leitura gravada | JR-13, JR-14 |
| Versão | `JOANA-INTEGRAL/1.8.3-r9.1-jj2-TST`; sem o encaixe continua `…-r9-TST` | JR-18, PF-11 |

`janelas.mjs` é o do D4, sem alteração.

**Observação, não corrigida (dono: D4):** o leitor de frases do `janelas.mjs` não conhece "mediante". Conferi: "Abra a janela do D1 mediante aprovação do Bruno" é lida como comando simples de abrir; com "quando o Bruno aprovar", vira dúvida e nada muda. O efeito fica limitado: abre janela só dentro do que foi assinado e não emite pedido. Não mudei, porque o módulo é do D4 e está fora do escopo da ordem.

## Matriz
| Item | Situação | Evidência (`evidencias/`) |
|---|---|---|
| F-1 na rota pública real, com contraprova na versão antiga | PASSA, 6/6 | `rota-real.txt` |
| Encaixe r9.1, JR-13 a JR-19 | PASSA, 7/7 | `jr.txt` |
| Bancada do D4 na r9.1 (NA-13 e 14 trocados por JR-13 e 14) | PASSA, 124/124 | `d4-1.txt`, `d4-2.txt`, `d4-3.txt` |
| Suíte da r9.1, peça desligada | PASSA, 189; 2 diferenças esperadas | `regressao-r9-1-desligado.txt` |
| Suíte da r9.1, peça ligada | PASSA, 188; 3 diferenças esperadas | `regressao-r9-1-ligado.txt` |
| Tela do D7, com função simulada | PASSA, 48/48 | `d7-tela.txt` |
| Pacote do D7 com o `4c13164`: instalação e volta no banco, e conector (JI-11) | PASSA, 10/10 | `d7-banco.txt` |
| Preflight de ida e volta desligado, com LC-03 e sufixo único | PASSA, 12/12 | `preflight.txt` |
| `deno check` da nativa com o encaixe | PASSA, 0 erros | `deno-check.txt` |
| `deno check` da `pts-hml` pública | 1 erro de tipo, o mesmo da base; nenhum novo | `deno-check.txt` |
| Canal direto do D3 (`canal-d3.sh`) | **FALTA** | precisa do `bf70796` e do `c14d419` |
| F-1 na v2.14-d3 e `completa-jj` com sufixo `-jj2` | **FALTA** | precisa montar no solutions-tests |
| `tela.sh`, JI-10 e JN-01 a 17 com o `4c13164` | **FALTA** | idem |
| HML, tablet, passkey real, Deno publicado | **FALTA** | só com ordem do Renato |

Diferenças esperadas na regressão: SQ-01 e DG-02 comparam com um banco sem a peça. O EN-13 espera recusar "Pode abrir uma janela para o D1?", que com a delegação ligada é atendido; as outras frases dele estão no JR-19.

Defeitos plantados do D4 (`mutacoes.sh`): **não repetidos**. O SQL dele não mudou.

## Lacuna concreta: montar a função `-jj2`
Para quem tem o `solutions-tests` (D1 com acesso):
1. No `montar.sh` de `homologacao/od016/janelas-joana-v2.14-d3-20261225/` (base `06eb917`), trocar o `capacidade-painel.patch` pelo deste ramo. Só o trecho da rota cresceu; `prontidao-edge.patch` e `prontidao.mjs` são os mesmos.
2. Trocar o sufixo da `VERSAO` de `-jj1` para `-jj2` e refazer o `SHA256SUMS`.
3. Conferir que `pts-hml/d3/` continua idêntico ao da base.
4. Rodar, com `DENO`, `D7_TESTS` e **`D7_JANELAS=<commit desta entrega>`**. O padrão dos testes é o `4c13164`, que não tem a F-1:
   - `D7_FUNCAO=<commit novo> D7_VERSAO=jj2 bash adaptadores-d4-d8/testes/sobre.sh tela.sh`
   - `bash adaptadores-d4-d8/testes/sobre.sh delegadas.sh`
   - `bash adaptadores-d4-d8/testes/canal-d3.sh`
   - `JJ_FUNCAO=… JJ_FUNCAO_ANTES=… bash integracao-janelas-joana/testes/rodar.sh`

   Se a pasta da montagem mudar de nome, ajustar `PF` em `tela.sh`.

## Ida e volta (nada autorizado por este documento)
**Ida, desligada:** Lote 1 já aplicado, só conferir → passkey no banco → `joana_operacional` **antes** das janelas (LC-03) → `janelas_delegadas.sql` → `conferir.sql` e `testes/conferir-integracao.sql`, tudo `t` → função `-jj2` → nativa com o encaixe → `retomada_nativa.sql`. Não rodar `ligar.sql`.

O `conferir-integracao.sql` acusa o LC-03, que o `conferir.sql` do D4 deixa passar.

**Volta:** `desligar.sql` → nativa r9.1 sem o encaixe → função anterior da mesma montagem, nunca a v2.13 → `retomada_nativa_volta.sql` → `janelas_delegadas_volta.sql`, sem janela aberta. No laboratório o banco volta idêntico (PF-07) e a função também (PF-12).

## Repetir
`git fetch origin '+refs/heads/*:refs/remotes/origin/*'` e `DENO=<deno 2.9> bash integracao-janelas-joana/testes/rodar.sh <saída>`. `PARTES="painel"` roda só JR, rota e preflight, em menos de um minuto.

**Simulados:** modelo, disparo, relógio, passkey e login do Supabase.
