# Janelas autônomas · instalação DESLIGADA (TSK-20261217-G1EB1T)

Pacote da tela (D7) com o D4 `ecd1db1`, no ramo `claude/d7-limites-individuais`. **Executado em 26/12/2026:** tela no PR 27; banco, rotas e nativa pelo D1. Depois, por ordem do Renato (21h25), a tela foi ligada à Central só para a passkey e a assinatura; ver `LEIA-ME.md`. O que segue é o registro da instalação desligada.

Pareceres do D3 (solutions-tests): `9561940`, instalar desligado APTO sobre a `c45a63f` (tela e banco); `dd1ca6b`, `ecd1db1` APTO, com J-1, J-2 e J-3 fechados. Da `c45a63f` para cá, a tela só mudou em comentários.

## Ordem
| Passo | Quem | O quê |
|---|---|---|
| 1 | D1 | Banco, função `pts-hml` com as rotas `janelas-joana` e Joana nativa, pelo pacote dele. O encaixe para a v20 que está no HML é o `0038f7a`, ainda com a `69eb3e6`: precisa trazer a `ecd1db1` antes |
| 2 | D7 ou D1 | Tela: juntar este ramo ao `main` do solutions-estudio. **Isso publica o Estúdio** |
| 3 | quem publicou | Conferir a tela no ar |

O passo 2 não depende do 1: desligada, a tela não chama a Central. O `ROTEIRO-INSTALACAO.md` do D4 ainda cita a tela `09d49e6` e a nativa r9.1; para a tela vale este arquivo e, para a nativa v20, o pacote do D1.

## Passo 2: publicar a tela desligada
1. `bash testes/assinatura-delegacao/instalacao.sh`: ensaia numa cópia descartável, sem enviar nada. Só seguir com as 7 linhas ✔.
2. `git checkout main && git pull && git merge --no-ff <commit deste pacote> && git push`. Só acrescenta arquivos. Nenhum existente muda e nenhuma página aponta para a tela.

## Passo 3: conferir no ar
1. `bash testes/assinatura-delegacao/instalacao.sh publicada`: 10 linhas ✔ (`TELA-SHA256SUMS`).
2. Abrir https://rf-sistemas.github.io/solutions-estudio/assinatura-delegacao/central.html: deve dizer "Esta tela ainda não está ligada à Central."

**Não fazer agora:** `sql/ligar.sql`, `data-ligado="1"` e link na Central.

## Voltar
`git revert -m 1 <commit da junção> && git push`. O `main` fica idêntico ao de antes, se nada mais tocou nestas pastas. Não mexe no banco, na função nem na Joana.

## Antes de ligar (outra autorização)
- Passkey real no tablet, rotas no ar, créditos extras da conta Claude desligados.
- Identidades na validade, segundo o D3: a do D3 vence em 31/12/2026 às 23:59 e a do D1 em 12/01/2027 às 01:19 (Bahia). Vencida, o agente sai da autorização e precisa de nova assinatura.
- Limites aceitos pelo D3 nesta versão: J-4, R-1 e "aprovado pelo D3" sem "já". Ao retomar, pôr a aprovação em outra frase.
- J-5 precisa ser fechado antes de incluir D4 a D8. Não afeta D1 e D3.
