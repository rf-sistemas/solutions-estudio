# Versão consolidada D4 + D1 para a auditoria conjunta do D3 (LABORATÓRIO, nada aplicado no HML)

Ramo `claude/d4-definitiva-d3` = D1 definitivo `b299beb` (que parte da integração `4b4bd02` do D4) + os ajustes que o D1 pediu ao D4. Os arquivos de `custodia/` são os do D1, sem alteração.

## O que o D3 audita

| Item | Dono | Onde |
|---|---|---|
| N-1 a N-5 (delta `4dad3b9..a3dfc04`) | D4 | `sql/d4_coordenacao.sql`, `nucleo/` |
| Regra única dos estados, conferidor, listagem | D1 | `custodia/sql/d1_custodia_estados.sql`, `custodia/conferir.mjs` |
| Trava em qualquer gravação (P-9) e registro automático | D4, pela regra do D1 | `sql/d4_c8_registro.sql` |
| **L-1** passkey da proposta conferida no banco | D1 confere, D4 cobra | `custodia/sql/d1_passkey_banco.sql`; `d4_co_limites` |
| **L-2** janela conferida no banco | D1 | `custodia/sql/d1_janela_passkey.sql` |
| Correção pendente da L-2 | proposta do D4 ao D1 | `proposta-d1/passkey-campo-ausente.patch` |

## Ajustes do D1 aplicados no D4

- `d4_co_limites` recusa todo ato cuja passkey não confere no banco. Vale para o coordenador, a porta direta, o acionamento e o reacionamento. Sem a função do D1 instalada, tudo é recusado.
- CO-07 e CO-36 com os testes do D1. CO-07 ganhou um terceiro passo: com a conferência do banco desligada, o coordenador ainda recusa.
- O laboratório usa uma só passkey de teste para a proposta e a janela, como a L-2 exige. Todas as suítes da coordenação rodam com L-1 e L-2 ligadas.
- `proposta-d1/ajuste-custodia-atos.patch` já foi aplicado pelo D1. O arquivo ficou só como histórico: não aplicar de novo.

## Furo achado na conferência da passkey no banco

`d1_passkey_confere` responde "confere" para uma assinatura **falsa sem o campo `autenticador`** (ou com ele nulo). O campo ausente vira NULL, a comparação com NULL não recusa e a função chega ao fim sem motivo de recusa. O `conferir.mjs` recusa a mesma assinatura.

- **Janela (L-2), aberto na entrega do D1:** quem tem a chave de serviço abre uma janela com assinatura falsa. LM-08 prova: `CORRECAO_D1=nao ARQ=limites bash coordenacao-d4/testes/rodar.sh LM-08` reprova com "janela aberta com credencial,cliente,assinatura".
- **Proposta (L-1), fechado no D4:** a gravação já recusava campo ausente; faltava a linha trocada por baixo, pelo administrador do banco. `d4_co_limites` agora exige os quatro campos antes de chamar o D1 (LM-07).
- **Correção:** `git apply coordenacao-d4/proposta-d1/passkey-campo-ausente.patch`. Exige os quatro campos e troca `not (...)` por `is not true`. As suítes a aplicam só numa cópia temporária.

## Ordem de aplicação (só com autorização do Renato)

1. `decisao-segura-d4/sql/d4_decisao_segura.sql`
2. SQL da coordenação (ver [LEIA-ME.md](LEIA-ME.md))
3. `d1_chave_renato`, gerada por `custodia/sql/gerar-chave-banco.mjs`, com a impressão conferida
4. `custodia/sql/d1_passkey_banco.sql`, já corrigido
5. `custodia/sql/d1_custodia_estados.sql`
6. `sql/d4_c8_registro.sql`
7. `custodia/sql/d1_janela_passkey.sql`

Volta na ordem inversa. Entre os passos 2 e 4 a coordenação recusa tudo, de propósito.

## Limites

| Caso | Situação |
|---|---|
| LM-02: o administrador do banco apaga a **última** suspensão, contornando os gatilhos | **Resta.** A custódia não vê; só o aviso já enviado à conversa |
| LM-04, LM-05 (RJ-11) e reacionamento: registro falso com a chave de serviço | Fechados pela L-1 |
| LM-07: assinatura trocada por baixo | Fechado; a custódia também acusa |
| LM-08: janela com assinatura falsa | Fechado **só com a correção acima** |
| Quem administra o banco pode trocar as próprias funções | Resta, fora do alcance do SQL |

Custo da L-1: cerca de 70 ms a mais por proposta em cada rodada do coordenador (medido: 1 proposta, 640 → 743 ms; 3 propostas, 670 → 874 ms).

## Testes e comandos (raiz do repositório; D3 com o clone de `solutions-tests` ao lado, ou `D3_REPO=`)

| Comando | Resultado |
|---|---|
| `bash coordenacao-d4/testes/rodar.sh` | 46/46 |
| `ARQ=limites bash coordenacao-d4/testes/rodar.sh` | 8/8; com `CORRECAO_D1=nao`, 7/8 (LM-08) |
| `bash coordenacao-d4/testes/d3.sh d1` (5db61c5, sem mudar) | 21/21 |
| `bash coordenacao-d4/testes/d3.sh rj-ajustado` | 21/22 |
| `bash coordenacao-d4/testes/d3.sh cj-d1` | 21/24 |
| `bash coordenacao-d4/testes/mutacoes.sh` | 101/101 |
| `bash decisao-segura-d4/testes/rodar.sh --sem-mutacoes` | 102/102, portão 11/11, PTS e disputas 8/8, reversão completa |
| `bash acionamento-d4/testes/rodar.sh` | 29/29 |
| `custodia/testes/rodar-*.sh` do D1 | passkey 11/11, janela 6/6, atos 7/7, fechamento 4/4, coordenação 5/5, portão 11/11, R 6/6, volta conjunta idêntica |

**As quatro reprovações dos testes antigos do D3 são esperadas:**

- RJ-11 e CJ-03 gravam uma assinatura falsa como preparo. O banco agora recusa essa gravação, e o teste para aí. LM-05 e CO-07 cobram o mesmo ponto.
- CJ-20 registra à mão estados que o coordenador já registrou. DI-01 e CO-45 cobrem.
- CJ-21 é incompatível com a regra dos fatos. O próprio D3 o trocou pelo DI-03.

O `SEM_L1=1` do `rodar-fechamento-d4.sh` deixou de servir de contraprova, porque a linha da L-1 já está no SQL do D4. As contraprovas são os defeitos L1a, L1b, L1c, L2a e L2b em `testes/mutacoes.mjs`.

**Não repetidos:** os defeitos plantados da decisão segura e do acionamento e a regressão do canal. O código que eles exercitam não mudou; no acionamento só o laboratório ganhou a opção de passkey.

Saídas em `evidencias/consolidada-d3.txt`.
