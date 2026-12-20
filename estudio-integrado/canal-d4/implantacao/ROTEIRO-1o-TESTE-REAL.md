# 1º teste real Renato ↔ Joana — parte do D8 (passos 5 e 6 do ROTEIRO v4 do D4)

**Nada disto foi implantado.** Cada passo é uma decisão do Renato, conferida pelo D3. Este roteiro segue o
`joana-estudio-d4/pacote-1a-utilizacao/ROTEIRO.md` do D4 @9835cf8 e não o substitui.

## Versões conferidas
- Canal da Joana: D4 v4 @9835cf8. Contrato `estudio.joana/2` 2.2.0, banco `estudio_joana/4`.
- SOL: v14 do D7 @96ee6e3 (main). O encaixe é `encaixe-sol/sol-v14-canal-joana.patch` e chega à v14 por merge do D7.
  A v14 não foi alterada.

## Pacote do D8
| Peça | Arquivo |
|---|---|
| Entrada da função nova `estudio-joana` (Deno) | `implantacao/estudio-joana/index.ts` |
| Serviço HTTP, sem Deno, testado no laboratório (C16) | `implantacao/estudio-joana/servico.mjs` |
| Anfitrião autenticado (o mesmo do laboratório) | `anfitriao-rota.mjs` |
| Wrapper do HML (formato do wrapper do Motor do D4) | `implantacao/estudio-joana/wrapper-estudio-joana-hml.ts` |
| Encaixe da tela na SOL v14 (merge do D7) | `encaixe-sol/sol-canal-joana.js` + `encaixe-sol/sol-v14-canal-joana.patch` |

A função usa só `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Não usa chave de IA e não conhece o Motor.
A rota e a conferência do cadastro são do D4, importadas sem mudança e fixadas em 9835cf80c6c66ac1cfc275631ca2674e08529781.

O que a função exige antes de a rota rodar:
- sessão válida do Supabase (401 sem ela);
- e-mail em `operadores` ativo (403 fora disso; na 1ª vez, só o Renato);
- Origin `https://rf-sistemas.github.io` (403 para outra origem; preflight só para essa origem);
- cadastro assinado com a passkey do Renato e conferido pela chave fixada do D4 (403 se a linha foi gravada por fora; 503 sem a conferência).

## Ordem (depois dos passos 0–4 do D4)
| # | Quem | Passo | Conferir | Volta |
|---|---|---|---|---|
| 0–4 | Renato | Passos 0, 1, 2, 2a, 3, (3a), 4 do ROTEIRO do D4: guarda do Motor, SQL v4, tela de assinatura publicada com o D7, bucket privado `estudio-joana`, cadastro assinado do Renato no projeto `teste`. **Ciência: não.** | o que o D4 indica em cada passo | a do D4 |
| 5a | D3 | Conferir este commit do D8 e o SHA dos arquivos (`SHA256SUMS`) | parecer | — |
| 5b | Renato | `estudio-joana/implantar.sh <ref> --confirmo` (wrapper já fixado no commit 360bc6a; ver `estudio-joana/LEIA-ME.md`) | `estudio-joana/fumaca.sh` F1–F8 | `estudio-joana/reverter.sh <ref> --confirmo` |
| 6 | Renato com D7 | Merge do encaixe na SOL (patch sobre a v14) e `data-ligado="1"` no `<script>` do encaixe | selo "Joana · resposta agendada"; Automático vai à Joana | `data-ligado="0"` |
| 7 | Renato e Joana | Teste assistido §4.1–4.7 do D4 | 0 chamadas ao Motor; cadeia ok | — |

**Fumaça 5** (passo 5b, sem gastar nada):
- `GET …/functions/v1/estudio-joana/estudio/v1/pedidos` com a sessão do Renato → **200**;
- o mesmo com outro login → **403**;
- sem login → **401**;
- `OPTIONS` vindo de outra origem → **403**;
- `…/estudio-joana/estudio-motor` → **404**;
- em `estudio_joana.autorizacoes_motor`, `count(*)` → **0**.

O 503 "sem cadastro" já está provado no laboratório (C15 e C16). No HML ele só aparece se a função for montada errada.

## Mensagem de teste sugerida (§4.1)
Projeto `teste`, Automático. Texto: "Teste 1 do canal: Joana, confirme que recebeu este pedido e este print." Anexar um print pequeno.

## O que o laboratório já provou (dados fictícios)
- `canal-d4.test.mjs`: 16/16 no Postgres 16 descartável com o banco v4.
  - C14: a chave do laboratório é a passkey fictícia do D4; a chave real do Renato a recusa.
  - C15: sem conferência = 503; cadastro gravado por fora = 403 só para aquela pessoa.
  - C16: esta função com um Supabase simulado (200/403/401/503, CORS, Storage por dono, nenhum caminho ao Motor).
- Ensaio na v14 @96ee6e3: 6/6, inclusive o rascunho do D7 (S06).
- Tela integrada: 22/22.

## Pontos de atenção
- **Hash dos anexos.** O D4 v4 (G-10) confere o `hash` do D6 sobre o texto do data URL. O D6 a5df514 calcula sobre os bytes.
  - Na ponte do D8, os bytes são conferidos primeiro e o hash é convertido para a convenção do D4.
  - O encaixe da SOL manda os arquivos sem o `hash` do D6. Por isso, não é afetado.
  - Quem mandar o hash do D6 direto ao adaptador do D4 recebe 409. A convenção precisa ser alinhada entre D4 e D6.
- `deno check` da função passou (`saidas/deno-check-estudio-joana.txt`). Não rodado aqui: a Supabase real. O teste de ponta a ponta com o MCP da Joana está em `TESTE-ASSISTIDO-PONTA-A-PONTA.md`.
