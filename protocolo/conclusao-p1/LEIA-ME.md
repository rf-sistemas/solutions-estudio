# P-1 · A Central não aceita conclusão sem recebimento nem fora da validade

ORD-20261224-2FA4K3P5 · tarefa TSK-20261223-PYGHAP · D1 · 24/12/2026 · **laboratório: nada foi aplicado, ligado nem publicado.**

## O defeito, na base real
- Os dois md5 lidos pela Joana no HML batem com fontes do repositório, sem diferença nenhuma:
  - `pts_central` `e869b431…` = `supabase/pts_hml_v5_10_central_impedimentos.sql`;
  - `_fase` `36ee2a61…` = `supabase/pts_hml_v5_5_central.sql`.
- Na v5.10, a op `fase` só confere emissor, nome da fase, ordem encerrada e detalhe vazio. Uma ordem `pendente` ou vencida é concluída com 201 (contraprovas P1-01' e P1-02').
- Conclusões simultâneas entram repetidas no histórico (P1-07').

## Já existia correção?
Não na base. A v5.11 e a v5.12 (`entrega/ord-20261215-z22cpk2t`, `entrega/ord-20261216-9b25s04m`, `entrega/ord-20261216-qfjvpewq`) só aceitam conclusão em `em_execucao` e não conferem a validade nesse ponto;
nunca foram para o HML e dependem de token. O canal Ed25519 do D3 já recusa ordem vencida, mas não exige recebimento. Nada disso foi duplicado nem alterado.
Também não achei em nenhum ramo uma correção ou "atividade manual" ligada ao P-1.

## A correção
`sql/p1_conclusao_guarda.sql`: **1 função e 1 gatilho novos**; nenhuma função existente muda, e os dois md5 acima continuam iguais.
Toda conclusão, por qualquer rota, vira uma linha em `pts_hml.ordem_atividade`. A guarda fica nesse ponto e só aceita se:
1. a ordem é do agente e não está encerrada;
2. está na validade: a menor entre a coluna `expira_em` e a do texto assinado. Ordem sem validade é recusada;
3. quem conclui é o emissor do canal do agente e registrou `recebida` ou `sessao_iniciada` depois da última retomada e do último impedimento.

Exceção única: a entrega de credencial que a própria Central grava. Ela não tem recebimento, mas a validade vale.

A recusa desfaz tudo (nem linha, nem estado, nem caixa). Pela Edge, o agente recebe 422 com o motivo. No canal do D3 o pedido fica registrado como recusado e a ordem continua aberta.

| Situação | Caminho autorizado |
|---|---|
| Sem recebimento | registrar `recebida` e concluir |
| Impedida | reabrir com ordem assinada, `recebida`, concluir (a guarda só exige novo recebimento depois do impedimento; ver Limites) |
| Vencida | registrar `impedimento` se quiser; cancelar com ordem assinada e emitir outra |

## Conferir, aplicar e voltar (só com auditoria do D3 e autorização do Renato)
1. `sql/conferir_antes.sql`: só leitura. Mostra a base, as ordens abertas que a guarda recusaria e as conclusões dos últimos 14 dias que não teriam passado, por agente.
2. `sql/p1_conclusao_guarda.sql`: recusa-se a instalar se `pts_central` ou `_fase` não forem os conhecidos; desiste em 3 s se a Central estiver ocupada.
3. `sql/p1_conclusao_guarda_volta.sql`: tira a função e o gatilho; o catálogo volta idêntico (P1-15).

## Provas (Postgres 16 descartável)
Comandos, na raiz do repositório: `testes/rodar.sh`, `testes/mutacoes.sh` e `testes/regressao.sh sem|com|adaptada <pasta>`, todos em `protocolo/conclusao-p1/`. As saídas estão em `evidencias/`.
- Próprias: **22 de 22** casos; **20 de 20** defeitos plantados pegos. Cobrem as negativas, os fluxos lícitos, a repetição, 20 conclusões simultâneas, cancelamento e retomada ao mesmo tempo, recuperação assinada, credencial, canal do D3, D4–D8 e PIL-03 (só banco).
- Suítes dos outros, com a guarda: **385 de 385** (coordenação 55, limites 8, acionamento 29, S20 30, autonomia 97, continuação 22, C-8 na custódia 5, decisão segura 139).
  - Para isso, `testes/atalho_de_teste.sql` registra a `recebida` que vários testes antigos pulam. Sem ele, esses testes reprovam (no S20, 8 casos), porque concluem sem receber: é o próprio defeito.
  - Acionamento e limites passam sem o atalho.
  - Sem a guarda, a decisão segura foi cortada por tempo em 105 casos, sem reprovação; as demais passam inteiras.
- O teste de concorrência pegou um impasse (deadlock) entre cancelar e concluir na minha primeira versão. A guarda agora trava na mesma ordem do cancelamento (P1-08).
- Não rodei: o pacote Edge (precisa do Deno, que não há aqui; a guarda não o toca) e as suítes do C-8 de `04cb4fb`, que está em outro ramo. Os pinos do C-8 não incluem `ordens` nem `ordem_atividade`.

## Limites
- **Rotinas que concluem sem receber param de concluir.** Pelo documento da rotina, o D1 registra `recebida`. A do D3 fica fora deste repositório: confira a linha dela em `conferir_antes.sql` **antes** de instalar.
- **Trabalho que termina depois da validade não conclui mais.** É o pedido da ordem; a validade precisa cobrir o trabalho inteiro.
- A guarda julga só a conclusão. Receber uma ordem vencida ou impedida continua possível, como hoje (P1-14). Assim, uma ordem impedida e recebida de novo sem reabertura assinada ainda conclui. Fechar isso mudaria o recebimento: decisão à parte.
- A sessão não é comparada: a ponte manda um endereço de execução diferente a cada pedido.
- Quem tem acesso de dono ao banco pode alterar `pts_hml.ordens` direto; isso não é rota de conclusão.
- HML não lido por mim: os md5 são os que a ordem traz. A Edge não foi exercitada; o 422 vem da leitura de `erroBanco` em `pts-hml/index.ts`.
