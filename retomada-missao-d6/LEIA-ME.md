# Retomada autorizada de missão parada por limite_rodadas

Pedido do Renato em 27/12/2026, para a missão MIS-20261227-79BBB0 (etapa 2, retorno 1161). **LABORATÓRIO: nada instalado no HML, que só foi lido.**

## Por que elevar o limite para 4 não bastou
1. O retorno 1161 já estava `encerrado`, e a guarda `_ret_protegido` não deixa reabrir o que terminou.
2. A missão e a etapa 2 ficaram `parada`; as rotinas só olham missão `ativa`.
3. A janela do D1 fechou "sem trabalho" às 18:31 UTC, depois do retorno (17:46). `_jd_precisa` ignora retorno mais velho que esse fechamento: mesmo reaberto, ficaria esperando janela sem ninguém pedir.

## O que o pacote faz
- `joana_memoria.retorno_recuperar(missão, retorno, autorização)`: um ato, uma transação.
  1. Confere: é o retorno que parou a missão, por `limite_rodadas`; sem veto, ordem por outra via, retorno mais novo, nem missão ativa ou mais nova no mesmo pedido.
  2. Refaz a decisão pela função do próprio ciclo (`_ret_avaliar`), com o limite atual.
  3. Abre a janela do D1 por `_jd_abrir`, a porta da delegação já assinada, com todas as travas dela. Janela aberta é reaproveitada.
  4. Guarda a fotografia do retorno, da etapa e da missão em `retorno_recuperacoes` (só acréscimo) e devolve o MESMO retorno ao ciclo.
- Dali em diante age só o que já existe: correção ao D1, entrega, auditoria do D3.
- `_ret_protegido` ganha uma exceção, válida apenas na transação que gravou a autorização. É a única função existente alterada; não está nos pacotes de instalação do D2 (ec71f3f) nem do D8 (b66906f).
- Recusa desfaz tudo, inclusive a janela. Repetir responde `ja_retomado`. Um retorno só é retomado uma vez.
- Nenhuma tarefa, intenção ou missão nova é criada. Só o dono do banco executa; não há tela nem rota.

## Situação real às 18:56 UTC: NÃO retomar a 79BBB0 agora
Às 18:42 UTC nasceu, no mesmo pedido, a MIS-20261227-AD3D45, que continua a 79BBB0 a partir da etapa 2. O D1 já entregou o C4 (dbbcfda, sobre 1d2b381) e o D3 concluiu a auditoria ORD-20261227-3TR92380; a missão nova já está na etapa 2 dela, o C5. Retomar o 1161 mandaria o D1 corrigir C4 e C5 de novo. O pacote recusa esse caso (RM-07). Só cabe retomar se a AD3D45 for cancelada.

## Usar (sessão assistida, só com ordem do Renato, depois do D3)
```
psql -v ON_ERROR_STOP=1 -f sql/instalar.sql
psql -v missao=MIS-... -v retorno=NNN -f sql/conferir.sql
psql -v missao=MIS-... -v retorno=NNN -v autorizacao='ordem do Renato de DD/MM HH:MM' -f sql/retomar.sql
```
Voltar: `sql/reverter.sql` devolve `_ret_protegido` idêntica. A trilha fica se houver linha.

## Testes (PostgreSQL 16 descartável, código real)
| Suíte | Resultado |
|---|---|
| `testes/rodar.sh` | 12 de 12. RM-00 mostra o defeito sem o pacote; RM-01 vai até a auditoria 3 do D3 sem outro ato |
| `testes/mutacoes.sh` | 18 de 18 defeitos pegos |
| `testes/regressao.sh` (suítes do D1) | 80 ok e 5 falhas antes e depois, as mesmas; já existiam na bancada |

Simulados: modelo, disparo, GitHub, passkey, sessões dos agentes e relógio. `_ret_protegido` da bancada é idêntica à do HML (md5).

## Limites
1. Não houve prova real.
2. `retorno_max_rodadas` é geral: 4 vale para todos os pedidos, não só esta missão.
3. A autorização é o texto registrado por quem executa; não é assinatura por passkey.
4. Só limite_rodadas em missão, e só até 72 h do retorno (regra do ciclo).
5. Se, depois da retomada, a função da Joana ficar fora do ar por mais de 60 min, a janela pode fechar e o retorno esperar outra janela do D1.
