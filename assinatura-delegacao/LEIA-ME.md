# D7 · assinatura única da delegação de janelas à Joana (TSK-20261217-G1EB1T)

Integração de laboratório com a entrega do D4 `5bc62c8` (janelas delegadas com B-1, R-1, L-1, F-1 e F-4 corrigidos). Continua o `033c925b`, que fica intacto. Nada publicado, nada ligado, sem PR e sem despesa. Banco, Joana nativa e ponte, funções do D1 e pasta do D4 não foram alterados.

## O que a tela faz
- **Assinar:** desenvolvedores, capacidade de cada um (por janela, em 24 h, horas), projetos e validade (permanente ou com data, no horário da Bahia). Uma digital cobre a delegação inteira.
- **Limite de cada agente:** 24, 50, 100 ou 200 acionamentos em 24 h, e um pode ser diferente do outro. Quem já tem outro número aprovado (D3 e D4 a D8, 6) o vê como mais uma opção.
- **Quantas assinaturas:** subir alguém acima do que ele tem na Central pede duas, primeiro os novos limites (`CAPACIDADE-JANELA/1`), depois a delegação. Manter ou reduzir pede uma, a delegação.
- **Saldo, agentes e ordens:** o que resta nas últimas 24 h, quem está disponível, trabalhando, pausado, sem saldo, bloqueado ou sem cadastro, e as ordens em andamento, na fila e impedidas. Tudo pela última leitura da Central, a cada 20 s, também durante o preenchimento.
- Se a segunda assinatura não vier, os novos limites ficam em vigor e a delegação continua como estava. A tela mostra em que passo está.
- **Como cabe no contrato do D4, sem mudança nele:** o texto assinado tem um máximo geral (`nivel`) e um limite por agente (`dia`). A tela põe em `dia` o número escolhido para cada um e em `nivel` o maior deles, sem baixar o que já está ligado. Quem não foi escolhido não muda.
- **Trava:** com uma janela assinada pelo Renato aberta, a Central não muda os limites, e a tela avisa antes da digital.
- **Sem cadastro não entra na autorização.** Bloqueado, com custo ou sem cadastro completo (canal, identidade, limites aprovados, acionamento e perfil) não pode ser marcado. A conferência se repete antes de cada digital. Se alguém assim já estiver numa autorização em vigor, a tela avisa e a próxima assinatura sai sem ele. Falta de preparo (rotina, ponte, conector) só avisa.
- **Pendente no banco (D4), antes de ligar.** O SQL do `5bc62c8` é igual ao do `4c13164e` e ainda: (1) aceita uma assinatura que cite agente sem cadastro válido, se ela chegar por fora desta tela; (2) reabre a janela de quem perdeu o cadastro e foi recadastrado, sem nova assinatura, até sozinho, com ordem na fila. A tela impede o primeiro caso para quem assina por ela, mas não tem como impedir o segundo. `bash testes/assinatura-delegacao/aceite.sh` mostra os 8 casos esperados: hoje 2 atendidos e 6 pendentes. A tela já entende a recusa (422, código `agente`).
- **Situação:** janela de cada desenvolvedor, uso, pausa, o que falta e últimos acontecimentos. Atualiza a cada 20 s.
- **Revogar agora:** uma confirmação, sem digital. Fecha as janelas delegadas; quem já trabalha termina a ordem.
- Só afirma o que a Central confirmou. Resposta perdida é conferida por leitura; sem leitura, diz "não confirmado". Reenviar usa a mesma assinatura.

## Arquivos
- `index.html`: prévia, com dados e digital simulados (`previa/`), 10 situações no seletor. `central.html`: a tela real, **desligada** (`data-ligado="0"`).
- `nucleo.mjs` (regras), `fluxo.mjs` (capacidade, delegação e revogação), `porta.mjs` (servidor), `tela.mjs` (desenho), `assinador-passkey.mjs` (passkey).
- O texto assinado vem de `../janelas-delegadas-d4/cliente/delegacao.mjs`, sem cópia: a tela só funciona com essa pasta junto.

## O que o servidor precisa (D1)
As rotas ainda não estão na `pts-hml`. **Nome único: `janelas-joana`**, o da proposta que o D4 escreveu para o D1 (`../janelas-delegadas-d4/painel/capacidade-painel.patch`). O nome `janelas-delegadas`, do `f3fc5cf`, deixa de valer. O humano vem do login:

| Rota | Uso |
|---|---|
| `GET /pts/v1/painel/central/janelas-joana/situacao` | situação, com `capacidade: { nivel, janela, niveis }` |
| `POST …/janelas-joana/capacidade` | `{ ordem, assinatura }`, classe `capacidade` |
| `POST …/janelas-joana/delegar` | `{ ordem, assinatura }`, classe `delegacao` |
| `POST …/janelas-joana/revogar` | `{ motivo }` |

O `status` do corpo vai também como código HTTP, e o `codigo` do banco precisa chegar à tela: sem ele, um 404 não prova que não há delegação. `/painel/central/delegacao` já existe e é outra coisa (quem pode emitir ordens).
Já usadas, sem mudança: `GET /painel/central?dias=7` (canais com `intervalo_min`, saldos e ordens, que já vêm), `GET /painel/resumo` (lista de projetos; sem o campo, a tela pede os códigos) e `GET /custodia/situacao`.

## Testes
`bash testes/assinatura-delegacao/rodar.sh`: 55 (25 de regra e contrato, 15 de tela, 15 com o banco). `node testes/assinatura-delegacao/mutacoes.mjs`: 36 defeitos plantados.
Os 15 com o banco usam a tela real, uma passkey virtual do Chromium, o trecho de rota que o D4 propôs (aplicado numa cópia do arquivo do D1) e o SQL do D4 num PostgreSQL 16 descartável. Simulados: o resto da função `pts-hml` e a chave.
O contrato é conferido contra os arquivos do D4: endereço, método, operações, corpo, faltas e acontecimentos. Se ele mudar um nome, AD-R21 ou AD-R22 acusa.
Não testado: passkey do Renato, tablet físico e HML.

`bash testes/assinatura-delegacao/aceite.sh`: aceite do cadastro no banco do D4, separado do total acima, porque ainda tem pendentes.

## Limites
- Esta tela não baixa o máximo geral da Central. Reduzir um agente aqui limita as janelas da Joana; uma janela assinada à mão pelo Renato ainda pode usar o limite maior. Para baixar também esse, a proposta do D4 traz a opção em `atividade.html`.
- As ordens são as dos últimos 7 dias, até 200, que é o que a Central devolve. Pendente com prazo vencido aparece só como contagem.
- **Plano Claude:** cada rotina aceita 30 disparos por hora por API, e a conta 100. O plano pode acabar antes de 100 ou 200 em 24 h; aí a ordem espera. Com os créditos extras ligados na conta, o excedente seria cobrado: conferir antes de subir o nível. A tela avisa, mas não consegue ler essa configuração.
- **Intervalo do canal:** 30 min dá no máximo 48 em 24 h; 10 min, 144. A tela mostra, mas não muda o intervalo.
- `atividade.html`, na proposta do D4, também ganha um bloco para assinar a capacidade. As duas telas usam a mesma rota e o mesmo texto.
- Pausar, retomar e ajustar limites sem nova assinatura existem no contrato do D4, mas não nesta tela. Hoje a retomada é pela conversa com a Joana.
- A janela assinada por atividade.html continua separada e prevalece sobre a delegada do mesmo desenvolvedor.

## Para ligar (só com ordem do Renato)
1. Pacote do D4 instalado, com o `aceite.sh` 8 de 8, na ordem do LEIA-ME dele. 2. Rotas acima no ar. 3. `data-ligado="1"` em `central.html` e link na Central. 4. Ensaio com a passkey real no HML.
Voltar: `data-ligado="0"`. Isso não revoga a delegação em vigor.
