# D2 no Solutions Estúdio, com a mesma capacidade técnica do D1

Pedido do Renato em 27/12/2026. **LABORATÓRIO: nada instalado, publicado, ligado, mesclado ou gasto.** O HML foi só lido. Parte do `main` 2a09c11.

## O que faltava ao D2 (medido no HML)
| Peça | D1 | D2 antes | Neste ramo |
|---|---|---|---|
| Identidade na ponte | `dev1-rotina` | `sem_identidade` | `d2-rotina`, gerada pelo Renato em `credencial.html` |
| Rotina e gatilho | ativos | `sem_endereco` | instruções prontas; o Renato cria |
| Emissor no registro | `dev1-claude` | `d2-hml` inativo e sem token; a caixa era da `ia-propria` | credencial própria (HMAC fora do banco); caixa passa ao `d2-hml` |
| Política da Central | liberado | bloqueado | libera no `ligar.sql` |
| Pedido pela Joana Nativa | "Encaminhe ao D1:" | não existia | "Encaminhe ao D2:" |
| Retorno à Joana Nativa | automático | não existia: o ciclo só conhecia o D1 | automático: entrega → D3 → correção ao **D2** → fim |
| Janela automática | sim | não | sim, só para trabalho do próprio D2 |
| Instalação em HML | entrega pacote; sessão assistida instala | idem | idem |

## Decisões
- **Quem escolhe o D2 é o titular, por comando explícito.** O banco relê o texto gravado e decide; a função e o modelo não escolhem. Sem o comando, tudo segue para o D1. Pedido ao D2 com ressalva não sai e não vira pedido ao D1.
- **Um executor por pedido, imutável.** A trava por tarefa do D6 impede D1 e D2 na mesma tarefa.
- **IA própria preservada:** o emissor `ia-propria` continua, só deixa de responder pelo D2. A rotina do D2 também alcança `ia-propria-solutions`, por ordem da Central.
- **Achado:** a ponte selava o pedido com o nome do agente. No D1 os dois nomes são iguais; no D2 o registro recusaria tudo. Agora sela com o emissor (`executar.mjs`, uma linha).

## Arquivos
`sql/`: `montar.py` gera a ida e a volta a partir de `base/funcoes-hml.json`; `conferir`, `ligar`, `desligar`. `funcao/`: `destino.mjs` e `encaixar.mjs` (sobre a v21; outra versão = PARA). Fora da pasta: `ponte/v2/agente.mjs`, `ponte/v2/executar.mjs`, `ponte-agentes.yml`, `credencial.html`, `docs/acionamento/d2-rotina.md`. Ativação: `ATIVAR.md`.

## Testes (PostgreSQL 16 descartável, código real)
| Suíte | Resultado |
|---|---|
| `testes/rodar.sh` — ciclo do D2 | 17 ok, 0 falhas |
| `testes/mutacoes.sh` — defeitos plantados | 19 de 19 pegos |
| `testes/regressao.sh` — suítes originais do D1, sem e com o D2 ligado | 74 ok e 4 falhas nos dois lados, iguais teste a teste |
| `testes/ponte.sh` — suíte original da ponte com cada identidade | 30/30 e 30/30; sem a correção do selo, 14 de 30 |
| `testes/credencial.mjs` — tela real no Chromium | ok |

As 4 falhas (JR-01, 05, 08 e 11) existem sem o D2: esses testes foram escritos para uma `_jd_precisa` diferente da que está no HML.
Simulados: modelo, disparo, GitHub, passkey, sessões dos agentes e relógio.

## Limites e pontos para o D3
1. **Não houve prova real.** A rotina do D2 não existe ainda; quem prova é o passo 10 do `ATIVAR.md`.
2. A bancada não tem tudo o que há no HML: ficaram fora a missão autônoma, o C-8, o `joana_op` e as guardas `d1_*` de conclusão. Lidas, as guardas e o C-8 são genéricos por agente; não foram executados com o D2.
3. A missão autônoma (hoje desligada) continua criando etapas só para o D1.
4. O ciclo da Joana Nativa ao D2 cobre só `solutions-estudio`. Trabalho em `ia-propria-solutions` vai por ordem da Central, sem o retorno nativo.
5. O encaixe é sobre a v21. Se a próxima nativa (D4, 81fa5a4) sair antes, refazer o encaixe.
6. O limite de 6 encaminhamentos e 6 ordens do ciclo por dia é da Joana Nativa e passa a ser dividido entre D1 e D2.
7. O teste em Deno/Supabase não foi feito; a função rodou no Node.
