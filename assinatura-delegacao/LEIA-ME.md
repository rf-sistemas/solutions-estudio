# D7 · assinatura única da delegação de janelas à Joana (TSK-20261217-G1EB1T)

Integração de laboratório com a entrega do D4 `8c498ab` (complementa o `7006dcd`). Parte do protótipo `f3fc5cf`, que continua intacto. Nada publicado, nada ligado, sem PR e sem despesa. Banco, Joana nativa e ponte, funções do D1 e pasta do D4 não foram alterados.

## O que a tela faz
- **Assinar:** desenvolvedores, capacidade de cada um (por janela, em 24 h, horas), projetos e validade (permanente ou com data, no horário da Bahia). Uma digital cobre a delegação inteira.
- **Capacidade configurável:** 24, 50, 100 ou 200 acionamentos em 24 h **por desenvolvedor** (não é a soma). Hoje a Central está em 24, com até 12 por janela. Mudar o nível pede duas assinaturas: primeiro a capacidade (`CAPACIDADE-JANELA/1`), depois a delegação. No mesmo nível, uma só.
- Se a segunda assinatura não vier, a capacidade fica em vigor e a delegação continua como estava. A tela mostra em que passo está.
- **Limite de cada um:** no nível 24, o menor entre a política e o canal da Central. Acima dele, os cadastrados vão até o nível. A assinatura da capacidade cita só os escolhidos já cadastrados e não reduz limite que ainda cabe. Reduzir o nível vale para todos.
- **Trava:** com uma janela assinada pelo Renato aberta, a Central não muda a capacidade, e a tela avisa antes da digital.
- Bloqueado ou com custo não pode ser marcado. Sem cadastro (hoje, D4 a D8) pode, com aviso de que só começa depois.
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
Já usadas, sem mudança: `GET /painel/central` (com `intervalo_min` do canal, que já vem), `GET /painel/resumo` (lista de projetos; sem o campo, a tela pede os códigos) e `GET /custodia/situacao`.

## Testes
`bash testes/assinatura-delegacao/rodar.sh`: 48 (22 de regra e contrato, 13 de tela, 13 com o banco). `node testes/assinatura-delegacao/mutacoes.mjs`: 27 defeitos plantados.
Os 13 com o banco usam a tela real, uma passkey virtual do Chromium, o trecho de rota que o D4 propôs (aplicado numa cópia do arquivo do D1) e o SQL do D4 num PostgreSQL 16 descartável. Simulados: o resto da função `pts-hml` e a chave.
O contrato é conferido contra os arquivos do D4: endereço, método, operações, corpo, faltas e acontecimentos. Se ele mudar um nome, AD-R21 ou AD-R22 acusa.
Não testado: passkey do Renato, tablet físico e HML.

## Limites
- **Plano Claude:** cada rotina aceita 30 disparos por hora por API, e a conta 100. O plano pode acabar antes de 100 ou 200 em 24 h; aí a ordem espera. Com os créditos extras ligados na conta, o excedente seria cobrado: conferir antes de subir o nível. A tela avisa, mas não consegue ler essa configuração.
- **Intervalo do canal:** 30 min dá no máximo 48 em 24 h; 10 min, 144. A tela mostra, mas não muda o intervalo.
- `atividade.html`, na proposta do D4, também ganha um bloco para assinar a capacidade. As duas telas usam a mesma rota e o mesmo texto.
- Pausar, retomar e ajustar limites sem nova assinatura existem no contrato do D4, mas não nesta tela. Hoje a retomada é pela conversa com a Joana.
- A janela assinada por atividade.html continua separada e prevalece sobre a delegada do mesmo desenvolvedor.

## Para ligar (só com ordem do Renato)
1. Pacote do D4 (`8c498ab`) instalado na ordem do LEIA-ME dele. 2. Rotas acima no ar. 3. `data-ligado="1"` em `central.html` e link na Central. 4. Ensaio com a passkey real no HML.
Voltar: `data-ligado="0"`. Isso não revoga a delegação em vigor.
