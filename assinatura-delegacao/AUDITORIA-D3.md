# Auditoria única do D3 · janelas autônomas, D4 + D7 (TSK-20261217-G1EB1T)

**Concluída.** Este arquivo descreve a `c45a63f`, a versão auditada. Pareceres do D3: `9561940` e `dd1ca6b` (solutions-tests). Versão vigente: `INSTALACAO-DESLIGADA.md`.

Um ramo só, com tudo: `claude/d7-limites-individuais`. Laboratório. Nada implantado, sem PR e sem despesa. A tela real nasce desligada (`data-ligado="0"`) e a peça do banco também.

## O que auditar
| Parte | Pasta | Origem |
|---|---|---|
| Banco, leitor de frases, propostas ao D1 e roteiro de instalação | `janelas-delegadas-d4/` | D4 `69eb3e6`, sem nenhuma alteração do D7 |
| Tela, prévia e regras | `assinatura-delegacao/` | D7 |
| Testes da tela, do contrato e do aceite | `testes/assinatura-delegacao/` | D7 |

Conferir que a pasta do D4 é a dele: `git diff --stat 69eb3e6 HEAD -- janelas-delegadas-d4` não mostra nada.

## Decisões do Renato que a versão precisa cumprir
| Decisão | Onde se prova |
|---|---|
| Agente sem cadastro válido não integra autorização efetiva | Banco: CD-01 a CD-04. Tela: AD-R25, AD-T15, AD-B07, AD-B13 |
| Recadastro não reativa autorização antiga | Banco: CD-06, CD-07. Tela: AD-R26, AD-T16, AD-B14 |
| Os outros agentes seguem, e o recadastrado volta com assinatura nova | CD-05, CD-08, AD-B14 |
| Limite de 24, 50, 100 ou 200 para cada agente | AD-R15, AD-R16, AD-T11, AD-B08, AD-B09 |
| Autorização permanente e revogação imediata | AD-T04, AD-T05, AD-B01, AD-B04 |
| Saldo, disponibilidade e ordens reais | AD-R23, AD-R24, AD-T14, AD-B12 |

## Como rodar
Precisa de Node 22+, PostgreSQL 16, Playwright com Chromium e todos os ramos do repositório (`git fetch origin '+refs/heads/*:refs/remotes/origin/*'`).

| Comando | Resultado do D7 em 26/12/2026 |
|---|---|
| `bash testes/assinatura-delegacao/aceite.sh` | 8 de 8 |
| `bash testes/assinatura-delegacao/rodar.sh` | 58 de 58 |
| `node testes/assinatura-delegacao/mutacoes.mjs` | 39 de 39 defeitos acusados |
| `bash janelas-delegadas-d4/testes/rodar.sh` | 142 de 142 (Joana nativa r5) |

O 35º defeito passou na primeira rodada; o teste AD-R26 foi reforçado e só esse defeito foi repetido. Não repetidos pelo D7, só relatados pelo D4: 139 testes com a nativa r4, 138 defeitos plantados e a bancada da r9.1.

## O que mudou na tela por causa da `69eb3e6`
O banco passou a devolver `assinado` nulo para quem perdeu o cadastro ou foi recadastrado. Sem ajuste, a tela mostrava esse agente como quem nunca entrou, sem aviso. Agora mostra “Falta assinar”, avisa no topo e só o inclui se o Renato marcar e assinar.

## Limites conhecidos
- Não testados: passkey real do Renato, tablet físico, HML e função `pts-hml` publicada.
- As rotas `janelas-joana` ainda não existem no servidor: a proposta está em `janelas-delegadas-d4/painel/capacidade-painel.patch`, e quem aplica é o D1.
- A tela separa “recadastrado” de “nunca entrou” pelo começo do texto do banco (“nova assinatura”), porque o código é o mesmo. O AD-R26 acusa se o texto mudar.
- O `ROTEIRO-INSTALACAO.md` do D4 cita a tela `09d49e6`. Vale o último commit deste ramo.
- Mudança de cadastro feita pelo administrador do banco com os gatilhos desativados e desfeita entre duas rodadas não deixa rastro (limite declarado pelo D4).
