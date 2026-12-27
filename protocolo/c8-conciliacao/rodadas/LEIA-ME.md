# C-8 rodadas — a dispensa do revisor aguenta nova rodada da mesma entrega

ORD-20261227-UZCKHG6R · TSK-20261223-PJCHZD · finalidade `c8-achados-finais-d3` · D1, 27/12/2026
**LABORATÓRIO.** Nada instalado, ligado ou gravado no HML. Fecha só os achados médios 1 e 2 do parecer ORD-20261227-A4HBFUFJ (nota PTS 27). Base: `4ca9d57`, com os md5 que a ordem diz instalados.

## Causa e correção
Os dois achados têm a mesma causa. `c8_dispensa` caía com **qualquer** ordem de execução ou auditoria posterior à entrega, mesmo sem resultado nenhum.

1. **Primeira auditoria CORRIGIR, segunda APROVADO:** a primeira contava como "auditoria mais nova que a entrega", e a gravação dava erro (D01: `C8F01`).
2. **Rodada nova depois de gravado:** reaprovar, ou deixar uma ordem vencer, religava revisor e auditor (D01: 2 acionamentos de cada, 2 reaberturas, 1 aviso).

Agora só um **fato autenticado posterior** derruba a dispensa. Muda um corpo, o de `c8_dispensa`. `c8_conciliar`, motor e vigia não são tocados.

| Depois da aprovação | Dispensa |
|---|---|
| Ordem só emitida, em curso, impedida, vencida ou cancelada | fica |
| Novo APROVADO da mesma entrega | fica |
| Parecer inválido: sem cabeçalho, de outro commit ou ordem, de outro agente, ou não assinado | fica |
| Entrega inválida: sem uma única linha `ENTREGA`, de outro emissor, com hash ou selo que não confere | fica |
| **CORRIGIR autêntico do auditor para esta entrega** | **cai**, e a cobrança de antes volta |
| **Entrega nova autêntica** | **cai**, mesmo que a antiga seja reaprovada |

Entre vários pareceres autênticos vale o mais novo; um inválido por cima não esconde um CORRIGIR real. Se a Central não responder sobre a assinatura de um CORRIGIR, ele conta. A prova original (etiqueta, evento da cadeia, hash das duas fases) segue exigida como antes.

## Testes
`bash protocolo/c8-conciliacao/rodadas/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, cerca de 20 segundos. Saída em `evidencias/testes-pg16.txt`, sem falha.

| Pedido da ordem | Testes |
|---|---|
| Achado 1 | D01, D02, A01 a A06 |
| Achado 2 | D01, D02, B00 a B07 |
| Entrega nova ou parecer inválido | N01 a N13 |
| CORRIGIR real e entrega nova efetiva | F01 a F12 |
| Concorrência, com motor e vigia | R01 a R03 |
| Caso já registrado (molde da WW8YZH) | W01 a W06 |
| Atributos, permissões e volta | I01 a I19 |
| Tarefas comuns | C01, C02 |
| Regra estragada de propósito | 19/19 pegas |

Regressão: C-8 original 60/60; C-8 focal 59/60, como na base (T12). Do C-8 revisor passam 29/31: Q01 e Q02 exigiam que uma ordem só emitida derrubasse a dispensa, que é o próprio achado 2. A suíte `revisor/`, sem este delta, dá a saída já registrada.

**Fictício na bancada:** os dados, a resposta HTTP dos agentes, a conferência Ed25519 (`pts_central_d4`) e a trilha do retorno nativo.

## Instalar (só com parecer do D3 e autorização específica do Renato)
`<P>` = `protocolo/c8-conciliacao/rodadas`. Mesmo usuário, dono das funções, em todos os passos.
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. `begin read only;` + `<P>/sql/conferir_rodadas.sql` + `commit;`: linhas `antes:`, `chave:` e `caso:` todas `true`. Qualquer `false`: parar e trazer a coluna `lido`.
3. `<P>/sql/c8_rodadas.sql`: uma transação, tudo ou nada. Recusa com chave do C-8 presente, com corpo, atributo, dono ou permissão diferente, ou se alguma dispensa já comprovada fosse cair.
4. Repetir a conferência: linhas `depois:`, `chave:` e `caso:` todas `true`.

A linha `caso:` lê a WW8YZH: `executada` no seq 6, dispensada, 2 ordens, 0 acionamento, 0 reenvio, 0 aviso. A instalação não grava nela nem em nenhuma tarefa (W02).

A conferência lê das quatro funções: corpo, linguagem, volatilidade, segurança, `search_path`, retorno, strict, leakproof, paralelismo, dono e permissões. Exige que só o dono execute `c8_dispensa` e `c8_conciliar`, e que `public`, `anon` e `authenticated` não executem motor nem vigia.

## Volta
`<P>/sql/c8_rodadas_volta.sql`, **antes** de `../revisor/sql/c8_revisor_volta.sql`. Devolve o corpo `037ffdc0…` letra por letra.

Se alguma tarefa perder a dispensa com o corpo antigo (teve rodada nova), a volta recusa e diz qual, porque o vigia acionaria o revisor em até 5 minutos. Para voltar assim mesmo: `set c8.aceita_acordar = 'sim';` na mesma sessão.

## Hashes
| | sha256 |
|---|---|
| `c8_rodadas.sql` | `ce0c4d4530281a50ba98545f05aa793f77361d8476b1fee8b47f468fe08eab22` |
| `c8_rodadas_volta.sql` | `128990b457e50eaf3198a9cbfa1a217f1fd2cf23617d0fb3809862e7fd1dacdd` |
| `conferir_rodadas.sql` | `3b13ce1f64758fd1e39de21ca39aaaf25d0239658ceea62752f9c6e7818cdfe9` |

md5 de `c8_dispensa`: antes `037ffdc0e871b4e935a1137d93515fec`, depois `b6817eb253d0623a64fb93132049c024`.

## Limites e pontos para o D3
1. **O HML não foi lido.** Os md5 de lá são os da ordem; dono e permissões, só o passo 2 prova.
2. **O texto da correção sugerida pelo D3 não foi lido:** o parecer está em `solutions-tests`, fora do ambiente desta rotina. Esta correção é do D1, feita a partir da nota 27. Comparar as duas.
3. Refazer a conclusão da **própria** ordem aprovada derruba a dispensa, como antes, mesmo com o mesmo commit: a entrega mudou depois do parecer.
4. Se a cobrança já reabriu o item depois de um CORRIGIR, um APROVADO posterior não o apaga: o item segue o caminho antigo (F11).
5. Veto do titular depois da gravação não derruba a dispensa, como antes. Antes da gravação, impede.
6. Achados 3 e 4 do parecer: o 3 é atendido pela conferência; o 4 (aviso de agente parado anterior continua aberto) fica fora, porque a ordem pede só o 1 e o 2.
7. Depois de instalado, `../revisor/sql/conferir_revisor.sql` acusa `c8_dispensa` como diferente. É esperado.
8. Quem escreveu o delta escreveu os testes. A auditoria é do D3.

`sql/*.sql` são gerados por `sql/montar.py`; o corpo novo está em `sql/dispensa.parte.sql`.
