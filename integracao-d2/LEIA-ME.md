# D2 no Solutions Estúdio, com a mesma capacidade técnica do D1

Pedido do Renato em 27/12/2026. **LABORATÓRIO: nada instalado, publicado, ligado, mesclado ou gasto.** O HML foi só lido. Parte do `main` 2a09c11.

## O que faltava ao D2 (medido no HML)
| Peça | D1 | D2 antes | Neste ramo |
|---|---|---|---|
| Identidade na ponte | `dev1-rotina` | `sem_identidade` | `d2-rotina`, gerada pelo Renato em `credencial-d2.html` (página própria) |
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

## Delta de 27/12 (tarde): v24 do D1 (`solutions-tests` e1d6145) e ajustes finais do D4 (d88127e)
**O SQL do D2 não mudou.** Mudaram o encaixe da função, a tela de credencial, a regra da rotina e os testes.
- **Missão autônoma é do D1.** Missão endereçada ao D2 é recusada com o motivo; nunca vira etapa do D1. A aprovação de um trabalho do D2 não anda a missão.
- **Missão que cita o D2** continua assinada com o texto original do titular.
- **Isolamento e continuidade do D4:** nenhuma função em comum com o D2; instalar antes ou depois dá o mesmo banco, com `isolamento_conferir()` ok.

### Quem protege cada recurso comum
| Recurso | Proteção |
|---|---|
| Tarefa | trava do D6: D1 e D2 nunca executam a mesma |
| Arquivo e módulo | `paralelo/paralelo.mjs`, antes de escrever e antes de concluir. Mesmo trecho mudado por ramo aberto de outro, ou arquivo reservado = o D2 cede |
| Tela de credencial | página só do D2; a comum voltou a ser a do `main` (a minha edição conflitava com ramos abertos do D1 e do D4) |
| Função e banco do HML | só sessão assistida, um pacote por vez; encaixe e SQL param se a base mudou |
| Auditor (D3) | fila única por ordem de chegada |
| Ramo `ponte-agentes` | um arquivo por pedido; push recusado = `pull --rebase`, nunca `--force` |
| Limite diário (6 e 6) | continua o mesmo, somado entre D1, missão e D2: nada foi aumentado |

### D8 (`solutions-tests` b66906f): decisão pendente
O pacote do D8, também não instalado, faz a mesma coisa e muda as mesmas funções. **Os dois não podem ser instalados juntos.** Quem chega depois para sozinho, sem deixar nada (D2-20). A escolha é da coordenação; para ter os dois, um precisa ser refeito sobre o outro.

## Arquivos
`sql/`: `montar.py` gera a ida e a volta a partir de `base/funcoes-hml.json`; `conferir`, `ligar`, `desligar`. `funcao/`: `destino.mjs` e `encaixar.mjs` (sobre a v24 do D1, conferida arquivo por arquivo em `v24.SHA256SUMS`; outra versão = PARA). `paralelo/`: guarda de arquivos. Fora da pasta: `ponte/v2/agente.mjs`, `ponte/v2/executar.mjs`, `ponte-agentes.yml`, `credencial-d2.html`, `docs/acionamento/d2-rotina.md`. Ativação: `ATIVAR.md`.

## Testes (PostgreSQL 16 descartável, código real)
| Suíte | Resultado |
|---|---|
| `testes/rodar.sh` — ciclo do D2 | 21 ok, 0 falhas, sobre a v24 (D2-18 a 21 são o delta) |
| `testes/mutacoes.sh` — defeitos plantados | delta: 2 de 2 pegos. Os 19 anteriores foram pegos sobre a v21 e não foram repetidos |
| `testes/regressao.sh` — suítes originais do D1, sem e com o D2 ligado | 81 ok e 4 falhas nos dois lados, iguais teste a teste; inclui a missão da v24 (MI-01 a 07), 7 de 7 |
| `testes/isolamento-d4.sh` — suítes originais do D4, sem e com o D2 ligado | 33 ok e 1 falha nos dois lados, iguais. A falha (PV-11) já existe na v24: o teste cria uma porta `joana_missao` que agora existe |
| `testes/paralelo.test.mjs` — guarda de arquivos, git real | ok |
| `testes/ponte.sh` — suíte original da ponte com cada identidade | 30/30 e 30/30; sem a correção do selo, 14 de 30 (rodada anterior; a ponte não mudou neste delta) |
| `testes/credencial.mjs` — tela real no Chromium | ok |

As 4 falhas (JR-01, 05, 08 e 11) existem sem o D2: esses testes foram escritos para uma `_jd_precisa` diferente da que está no HML.
Simulados: modelo, disparo, GitHub, passkey, sessões dos agentes e relógio.

## Limites e pontos para o D3
1. **Não houve prova real.** A rotina do D2 não existe ainda; quem prova é o passo 10 do `ATIVAR.md`.
2. A bancada não tem tudo o que há no HML: ficaram fora o C-8, o `joana_op` e as guardas `d1_*` de conclusão. Lidas, as guardas e o C-8 são genéricos por agente; não foram executados com o D2.
3. Com o D2 instalado, a volta completa da missão do D1 (`missao_volta.sql`) para e pede antes a volta do D2. Desligar a missão funciona normalmente.
4. O ciclo da Joana Nativa ao D2 cobre só `solutions-estudio`. Trabalho em `ia-propria-solutions` vai por ordem da Central, sem o retorno nativo.
5. O HML ainda está na v21. O D2 só entra depois da v24 publicada; outra versão = refazer o encaixe.
6. O limite diário somado: pedidos ao D2 consomem a mesma cota da missão do D1; ao atingir, a etapa espera e sai sozinha depois.
7. O teste em Deno/Supabase não foi feito; a função rodou no Node.
8. A guarda de arquivos é regra da rotina do D2. O D1 não foi alterado e não roda essa guarda.
