# Janela do D1 para a correção pedida pelo D3

ORD-20261227-L0ZUYXM7 · TSK-20261217-G1EB1T · finalidade `janela-retorno-corrigir` · D1, 27/12/2026
**LABORATÓRIO.** Nada aplicado, implantado, ligado, mesclado ou gasto. O HML não foi lido. Nenhuma ordem real foi criada: tudo é simulação com dados fictícios.

## A lacuna, reproduzida (JR-00)
1. O D3 conclui com `CORRIGIR` e o D1 está sem janela (a dele fechou por falta de trabalho durante a auditoria).
2. O retorno nativo guarda a correção como `aguardando / corrigir / sem_janela`. Ele não emite ordem sem janela.
3. A rodada das janelas pergunta a `_jd_precisa('dev1-claude')` se há trabalho. Ela só enxerga ordem e pedido do titular, e responde que não.
4. A janela não abre, a ordem não nasce, e depois de 72 h o evento vai ao titular (`evento_antigo`).

## O delta
Uma função de leitura (`pts_hml._jd_retorno_corrigir`) e **uma linha** em `pts_hml._jd_precisa`: correção do D3 esperando por janela conta como trabalho do D1. O caminho seguinte é o que já existe: a rodada abre a janela, e a agenda da nativa reavalia o evento e emite a ordem.

- **Só o D1.** A linha é inserida no texto que estiver instalado, sem substituir a função. A correção do D3 (`b595f80`) fica como está, antes ou depois desta.
- **O escopo não precisou mudar.** A janela delegada do D1 não tem lista de tarefas; a trava dele é o projeto da delegação, e a função confere isso.
- **Conta só se o ciclo a emitiria depois:** retorno nativo ligado, evento posterior à ativação, até 72 h, código `sem_janela`, `fora_do_escopo` ou `janela_curta`, pedido não cancelado nem suspenso, sem veto e sem mensagem do titular por ler.
- **Não abre, não emite e não aciona nada.** Assinatura, pausa, revogação, prontidão, saldo e duplicidade continuam nas travas de sempre.

## Aceite
| Exigido | Teste |
|---|---|
| Janela do D1 abre e uma única ordem de correção é retomada, com um disparo | JR-01, JR-10 (rodadas, ciclos e agendas ao mesmo tempo) |
| Ciclo D1 → D3 → D1 → D3 aprovado, sem ninguém abrir janela | JR-02 |
| Veto, mensagem não lida e desistência | JR-05 |
| Pausa | JR-06 |
| Revogação, D1 fora da delegação, peça desligada | JR-07 |
| Escopo (projeto) | JR-08 |
| Saldo do dia | JR-09 |
| Prontidão | JR-12 |
| Janela já aberta e `APROVADO`: nada muda | JR-03, JR-04 |
| D3 preservado | JR-14 (mesma resposta com e sem o delta), JR-13 (convive nas duas ordens de instalação) |
| Prazo, ativação, códigos e corte | JR-11, JR-15 |

## Resultados
| Suíte | Resultado |
|---|---|
| Deste delta (JR-00 a JR-15) | 16 ok, 0 falhas |
| Defeitos plantados no delta | 17 de 17 pegos |
| Original do retorno nativo | 67 ok sem o delta, 67 ok com ele |
| Originais das janelas | 87 ok sem o delta; 86 ok e 1 falha (CM-09) com ele |

**A CM-09 é instável, com ou sem o delta.** Repetida 26 vezes em cada banco, falhou 8 sem ele e 11 com ele. Pela leitura do teste (do D4), duas assinaturas ficam a cerca de 0,6 s e a data tem precisão de segundo; quando caem no mesmo segundo, o banco recusa antes, por `assinatura_antiga`. A proteção continua valendo. Não mexi no teste. Das suítes das janelas ficaram fora as de instalação, capacidade, painel, prontidão e nativa, que dependem da bancada própria delas.

```
bash testes/rodar.sh                          # JR-00 a JR-15, cerca de 1 min
bash testes/mutacoes.sh                       # defeitos plantados
PECA_R=retorno bash testes/regressao.sh       # suíte original do retorno nativo, sem e com o delta
PECA_R=janelas bash testes/regressao.sh       # suítes originais das janelas, sem e com o delta
```
Reais: Central, PTS, canal assinado do D3, nativa r9.1, retorno nativo (`f47eb85`) e janelas delegadas (`ecd1db1`), em PostgreSQL 16. Simulados: modelo, disparo, GitHub, passkey, sessões dos agentes e relógio.

## Instalar (só depois do parecer do D3 e com autorização do Renato)
1. `sql/conferir.sql`: nenhuma linha `PARAR`; anotar os dois md5.
2. `sql/janela_retorno_corrigir.sql`. Se `_jd_precisa` não for a esperada, ou já tratar a correção, ele para sem mudar nada.
3. `sql/conferir.sql` de novo: "instalado", e o md5 de `_jd_escopo` igual.

**Volta:** `sql/janela_retorno_corrigir_volta.sql`. Tira a linha e a função, e `_jd_precisa` volta byte a byte ao que era. Voltar este delta **antes** de voltar o retorno nativo ou as janelas.

## Para o D3 olhar
1. **A `b595f80` não foi vista.** Está num repositório que esta rotina não acessa. `testes/simulacao-d3.sql` é uma reconstrução minha, feita do texto da ordem, só para a bancada. Falta conferir com o código real: rodar o `conferir.sql` onde ela está instalada mostra se o delta entra (linhas 4 e 5).
2. **O retorno nativo do laboratório é o `f47eb85`.** Se o HML tiver uma versão mais nova, o que importa são os nomes `retornos`, `_ret_cfg`, `_ret_ligado`, `_ret_veto` e `_enc_nao_lida`.
3. **Prazo de 72 h:** o delta usa o menor entre 72 h e `retorno_max_horas`.
4. **Limite que já existia:** se o D1 não abrir sessão, a Central reaciona a mesma ordem uma vez. Acontece igual sem o delta (JR-03).
