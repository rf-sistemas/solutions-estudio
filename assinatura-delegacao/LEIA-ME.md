# D7 · assinatura única da delegação de janelas à Joana (TSK-20261217-G1EB1T)

Protótipo de laboratório sobre a entrega do D4 `7006dcd`. Nada publicado, nada ligado, sem PR e sem despesa. Banco, Joana nativa e ponte não foram alterados; a pasta do D4 também não.

## O que a tela faz
- **Assinar:** desenvolvedores, capacidade de cada um (por janela, em 24 h, horas), projetos e validade (permanente ou com data, no horário da Bahia). Uma digital cobre tudo.
- **Capacidade:** o teto de cada campo é o menor entre o contrato do D4, a política e o canal da Central. Bloqueado ou com custo não pode ser marcado. Sem cadastro (hoje, D4 a D8) pode, com aviso de que só começa depois.
- **Situação:** janela de cada desenvolvedor, uso, pausa, o que falta e últimos acontecimentos. Atualiza a cada 20 s.
- **Revogar agora:** uma confirmação, sem digital. Fecha as janelas delegadas; quem já trabalha termina a ordem.
- Só afirma o que a Central confirmou. Resposta perdida é conferida por leitura; sem leitura, diz "não confirmado". Reenviar usa a mesma assinatura.

## Arquivos
- `index.html`: prévia, com dados e digital simulados (`previa/`), 8 situações no seletor. `central.html`: a tela real, **desligada** (`data-ligado="0"`).
- `nucleo.mjs` (regras), `fluxo.mjs` (assinar e revogar), `porta.mjs` (servidor), `tela.mjs` (desenho), `assinador-passkey.mjs` (passkey).
- O texto assinado vem de `../janelas-delegadas-d4/cliente/delegacao.mjs`, sem cópia: a tela só funciona com essa pasta junto.

## O que o servidor precisa (D1)
As rotas ainda não existem na `pts-hml`. Endereço proposto, com `rotaDelegacao()` do D4 e o humano tirado do login:

| Rota | Uso |
|---|---|
| `GET /pts/v1/painel/central/janelas-delegadas/situacao` | situação |
| `POST …/janelas-delegadas/delegar` | `{ ordem, assinatura }` |
| `POST …/janelas-delegadas/revogar` | `{ motivo }` |

O `status` do corpo vai também como código HTTP, e o `codigo` do banco precisa chegar à tela: sem ele, um 404 não prova que não há delegação. `/painel/central/delegacao` já existe e é outra coisa (quem pode emitir ordens).
Já usadas, sem mudança: `GET /painel/central`, `GET /painel/resumo` (lista de projetos; sem o campo, a tela pede os códigos) e `GET /custodia/situacao`.

## Testes
`bash testes/assinatura-delegacao/rodar.sh`: 31 (14 de regra, 10 de tela, 7 com o banco). `node testes/assinatura-delegacao/mutacoes.mjs`: 16 defeitos plantados.
Os 7 com o banco usam a tela real, uma passkey virtual do Chromium e o SQL do D4 num PostgreSQL 16 descartável. Simulados: a função `pts-hml` (só repassa) e a chave.
Não testado: passkey do Renato, tablet físico e HML.

## Limites
- Pausar, retomar e ajustar limites sem nova assinatura existem no contrato do D4, mas não nesta tela. Hoje a retomada é pela conversa com a Joana.
- A janela assinada por atividade.html continua separada e prevalece sobre a delegada do mesmo desenvolvedor.

## Para ligar (só com ordem do Renato)
1. Pacote do D4 instalado na ordem do LEIA-ME dele. 2. Rotas acima no ar. 3. `data-ligado="1"` em `central.html` e link na Central. 4. Ensaio com a passkey real no HML.
Voltar: `data-ligado="0"`. Isso não revoga a delegação em vigor.
