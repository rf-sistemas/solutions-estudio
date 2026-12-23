# D1 · RT-4, C-8 e C-9 (22/12/2026) · laboratório, NÃO APLICADO NO HML

**Ramo.** `claude/d1-rt4-c8-c9`, sobre o ramo do D4 `claude/d4-coordenacao-joana` @`2ca9fc4`. Este commit só mexe em `custodia/`. Nada dos ramos do D4 foi alterado.

**Pareceres D3 atendidos.**
- Reauditoria `e3c7449`: I-1 / RT-4.
- Coordenação `2ca9fc4`: C-8 e C-9, mais o RT-4 com a listagem.

## O que muda

| Item | Arquivo | Mudança |
|---|---|---|
| RT-4 | `custodia/conferir.mjs` (oficial, D1) | Fechamento automático (`devolvida_auditoria` por `orquestrador`) só vale sem passkey, sem data, sem motivo assinado, **sem impressão da chave** e **sem evento assinado na cadeia** que cite a decisão. A decisão do Renato disfarçada no banco (teste X3 do D3) passa a ser acusada. Listagem antiga, sem `cadeia`, nunca aceita fechamento automático. |
| RT-4, cruzamento inverso | idem + listagem | Evento assinado da cadeia cuja decisão sumiu do banco é acusado como **decisão apagada**. Era o limite antigo citado pelo D3. |
| C-9 | idem + listagem | A listagem traz as autorizações `COORDENA/1` (corpo + passkey) e as ordens coordenadas. O conferidor confere cada assinatura com a chave do Renato e acusa ordem sem autorização válida (apagada, trocada ou de outra proposta). |
| Listagem | `custodia/sql/d1_custodia_estados.sql` | `pts_custodia('listar')` ganha `conferencia: "D1-CUSTODIA/2"`, `cadeia` em cada decisão, `eventos_decisao`, `autorizacoes` e `ordens_coordenadas`. É uma troca pontual conferida, aplicada depois do SQL do D4. |
| C-8 | idem | Na tarefa da **coordenação autônoma** (`d4_co_itens`) com ordem da Central, o agente só registra: `em_execucao` com a ordem **recebida**; `executada` com a ordem **concluída com uma única linha ENTREGA**; `em_teste` e `aguardando_aprovacao` só com **entrega + PARECER APROVADO do auditor para o mesmo commit**, usando `d4_conteudo_central` do D4, que também cobra o Ed25519 com `so_ed25519` ligado. Cada estado gravado **cita o fato** (ordem, commit, parecer). Fora da coordenação, nada muda; a configuração `c8_estados_central = true` estende a regra a toda tarefa com ordem da Central, por decisão do Renato. Nenhum emissor ganha projeto. |

As trocas só são aplicadas se cada trecho procurado aparecer **exatamente uma vez**. A volta (`d1_custodia_estados_volta.sql`) desfaz em ordem inversa e devolve funções e permissões **idênticas** (md5). No HML, os 5 trechos aparecem uma vez cada (leitura de 23/12, 00:5x UTC). Lá a coordenação não está instalada, então o C-8 ficaria dormente.

## Testes (Postgres 16 descartável, chaves de teste, sem rede)

| Suíte | Resultado | Arquivo |
|---|---|---|
| Portão RT do D3 (`cbf91c9`), arquivos dele sem mudança, conferidor **OFICIAL** | **11/11** (antes 10/11: faltava o RT-4) | `saidas/rt4-portao.txt` |
| D1 R-01..R-06: automático legítimo; X3 disfarçado; só a impressão; listagem antiga; decisão apagada; o que já era acusado | 6/6 | idem |
| Volta do SQL do D1 | idêntica | idem |
| D1 K-01..K-05: C-9 (válida, apagada, trocada) e C-8 (fato citado; sem ENTREGA; com CORRIGIR) | 5/5 | `saidas/coordenacao-d1.txt` |
| Auditoria do D3 da coordenação (CJ), com o SQL do D1 | **CJ-18, CJ-20 e CJ-22 passam agora** (+ CJ-13, 14, 19) | `saidas/d3-cj-com-d1.txt` |
| CJ-21 com o C-8 neutralizado (só teste: caminho antigo, estados antes do parecer) | passa: o RT-4 não acusa a reprovação do auditor | `testes/lab-coordenacao-d1-sem-c8.sql` |
| Suíte de coordenação do D4, com o SQL do D1 | **24/24** | `saidas/d4-coordenacao-com-d1.txt` |
| Suíte da decisão segura do D4 com o conferidor oficial | 100/102 (ver abaixo) | `saidas/d4-decisao-segura-conferidor-oficial.txt` |

### Os 2 testes do D4 que mudam, e por quê

- **W1** testa a **proposta** do D4 (`conferir.patch`) contra o conferidor oficial. A proposta foi substituída por esta versão, que é mais estrita, e o `patch` não aplica mais. O teste deve sair, ou passar a usar o oficial.
- **G8** usa o conferidor oficial num banco **sem** a listagem do D1. Sem `cadeia` não há como provar o fechamento automático, e por isso ele é acusado. Com o SQL do D1 aplicado, os 12 testes G (G1..G12) passam.

### CJ-21 no laboratório completo

Com o C-8 ligado, a premissa do CJ-21 não acontece mais: os estados não andam antes do parecer. A tarefa fica em `atribuida`, e o teste chama `_apos_reprovacao_auditoria` direto, o que dá `atribuida → erro` inexistente. O D3 deve ajustar o caso ou aceitá-lo como impedido pelo C-8. O RT-4 nesse caminho está provado à parte, na linha acima.

## Para o D4 (integração)

1. Aplicar `custodia/sql/d1_custodia_estados.sql` depois de `d4_decisao_segura.sql` e `d4_coordenacao.sql`, e a volta antes das voltas do D4.
2. No `decisao-segura-d4/testes/rodar.sh`: retirar o `patch` da `proposta-conferidor` e criar o molde com o SQL do D1, como faz `custodia/testes/rodar-d1.sh`. Com isso, o D3-1 vira "11 de 11 com o conferidor oficial", o W1 sai e o G8 volta a passar.
3. Nos estados: a coordenação não precisa registrar nada a mais. O agente só consegue avançar o estado quando a Central tem o fato, e o evento já cita a ordem e o commit.

## O que ainda impede a programação autônoma pelo Maestro (pareceres do D3)

| Responsável | O que falta |
|---|---|
| D4 | C-1 a C-7, e I-4 da reauditoria (coluna `uso_leitura` e lista de tipos em `d4_retiradas`) |
| D7/D8 | I-2, botão da interrupção assinada |
| Renato | Ligar `so_ed25519`; definir como o D3 recebe a auditoria; ativar D4 a D8; proteger o main (sem squash/rebase); decidir se `c8_estados_central` vale para todas as tarefas |
| Quem integra | I-3, junção ao main sem pegar as telas antigas do ramo |

Restos menores do D3, que não são impedimento: X5, X6 e C-10.
