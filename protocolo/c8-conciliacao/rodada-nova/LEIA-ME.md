# C-8 rodada nova — entrega nova depois de `executada` não religa o revisor legado

ORD-20261227-0FZ8FS3X · TSK-20261223-PJCHZD · finalidade `c8-fechamento-autonomo-rodada-nova` · D1, 27/12/2026
**LABORATÓRIO.** Nada instalado, ligado ou gravado no HML. Fecha o impedimento residual do parecer ORD-20261227-LD50NJTT (nota PTS 29). Base: `58fa2e0`.

## O problema e a escolha
Depois de gravada como `executada`, uma entrega **nova** derrubava a dispensa para sempre, mesmo auditada e APROVADA (D01: 2 acionamentos do revisor, 2 do auditor, 2 reaberturas e 1 aviso).

**Não há devolução automática.** No PTS, o único caminho para sair de `executada` sem ato humano passa pelo estado `erro`. Numa rodada nova nada falhou, e gravar `erro` seria falsificar. A ordem aceita mecanismo equivalente, e é este: a dispensa passa a acompanhar **a entrega que vale hoje**, conferida ao vivo na Central. Funciona sozinha, porque motor e vigia já perguntam a `c8_dispensa`. A tarefa continua `executada`, e a ordem dos passos deixa de importar.

| Situação da entrega mais nova | Dispensa |
|---|---|
| APROVADO assinado do auditor independente para o commit dela, mesmo executor e repositório da original, sem veto do titular até o parecer | fica (`nova_aprovada`) |
| Entrega nova, ou CORRIGIR, há menos de 60 min | fica (`em_curso`) |
| A ordem que a trata (auditoria, ou correção depois de CORRIGIR) está viva e no prazo | fica (`em_curso`) |
| Parou, venceu ou foi impedida; parecer falso, não assinado, de outro commit ou fora do formato | **cai**, e a cobrança de antes volta |

`em_curso` não é aprovação: só evita cobrar o revisor legado em paralelo com a rodada. O leitor do cabeçalho `PARECER:` é o mesmo de antes; não foi alargado.

## O que muda no banco
| Função | Mudança |
|---|---|
| `c8_vigente(tarefa)` | nova, só leitura: diz qual entrega vale e por quê |
| `c8_dispensa(tarefa)` | passa a perguntar a `c8_vigente` |
| `c8_rodada(tarefa, gravar)` | nova, opcional: uma nota do orquestrador na cadeia com as duas fases da rodada aprovada. Simula por padrão; não muda estado |
| `c8_foco(tarefa)` | além de `c8_focal`, aceita o caminho geral, se ligado |
| `c8_nativos_passo()` | nova: um passo do caminho geral, uma tarefa por chamada |

Não toca `c8_conciliar`, `c8_parecer`, motor, vigia, tabela, gatilho, agenda, chave nem dado. As funções são fechadas a todos, menos ao dono.

## Caminho geral (preparado, DESLIGADO)
Sem a chave `c8_nativos`, `c8_nativos_passo()` responde 409. Este delta não cria a chave nem a agenda. Ligar é decisão do Renato, depois do parecer do D3:
- chave: `{"ligado": true, "repos": ["rf-sistemas/solutions-estudio"], "desde": "AAAA-MM-DDTHH:MM:SSZ"}`;
- agenda: `select cron.schedule('pts-hml-c8-nativos', '* * * * *', 'select pts_hml.c8_nativos_passo()')`.

Só entra ciclo que o retorno nativo encerrou como apto, de repositório da lista e posterior a `desde`. A prova continua sendo a de `c8_parecer` (assinatura, hash, veto, mensagem por ler). Tarefa citada em `c8_focal` com defeito ou vencida não cai na regra geral. **Ligada, a chave dispensa a autorização por tarefa.** Para desligar, retirar a agenda e a chave.

## Testes
`bash protocolo/c8-conciliacao/rodada-nova/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, cerca de 35 segundos. Saída em `evidencias/testes-pg16.txt`, sem falha.

| Aceite da ordem | Testes |
|---|---|
| Rodada nova após executada | D01, D02, A01 a A06, A11 |
| CORRIGIR → nova entrega → APROVADO | D02, A07 a A10 (depois de gravar), G11 (antes) |
| Concorrência | R01 a R04 da bancada |
| Expiração | E01 a E09 |
| Prova falsa | P01 a P17 |
| Veto do titular | V01 a V05, G10 |
| Zero ordem ou revisor duplicado | D02, W04, R02 |
| Tarefas comuns intactas | C01 a C04, com a chave geral ligada e desligada |
| Piloto (molde da WW8YZH) | W01 a W06, Z01 |
| Instalação inerte, permissões e volta | I01 a I18 |
| Regra estragada de propósito | 35/35 pegas |

**Regressão, sem esconder o que mudou:** C-8 original 60/60; focal 59/60 e revisor 29/31, como na base. Em `rodadas/`, 39/39 com `c8_curso_min` = 0. Com o prazo padrão, 28/39: os outros 11 exigiam cobrança **na hora** depois de CORRIGIR ou entrega nova, e agora ela espera até 60 min.

**Fictício na bancada:** os dados, a resposta HTTP dos agentes, a conferência Ed25519 (`pts_central_d4`) e as linhas do retorno nativo. Prazos vencidos são simulados com prazo 0 ou data plantada. Em R01, as duas sessões chamam o passo e também o conciliador de cada candidata, porque o passo escolhe a vez pelo minuto.

## Instalar (só com parecer do D3 e autorização específica do Renato)
`<P>` = `protocolo/c8-conciliacao/rodada-nova`. Mesmo usuário, dono das funções, em todos os passos.
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. `begin read only;` + `<P>/sql/conferir_rodada_nova.sql` + `commit;`: linhas `antes:`, `ausente:`, `chave:`, `nativa:` e `caso:` todas `true`. Qualquer `false`: parar e trazer a coluna `lido`.
3. `<P>/sql/c8_rodada_nova.sql`: uma transação, tudo ou nada. Recusa com chave do C-8 presente, com corpo, atributo, dono ou permissão diferente, ou se alguma dispensa fosse cair.
4. Repetir a conferência: linhas `depois:`, `chave:`, `nativa:` e `caso:` todas `true`.

Inerte quer dizer: sem chave, sem agenda e sem gravar nada. A troca de `c8_dispensa` **vale na hora** para tarefas já gravadas pelo C-8 que tenham rodada nova.

## Volta
`<P>/sql/c8_rodada_nova_volta.sql`, antes das outras voltas do C-8, com a chave e a agenda retiradas. Devolve o banco idêntico. Se alguma tarefa fosse perder a dispensa, recusa e diz qual; para voltar assim mesmo: `set c8.aceita_acordar = 'sim';` na mesma sessão.

## Hashes
| | sha256 |
|---|---|
| `c8_rodada_nova.sql` | `fbd53b5ed408bbcba4e08800a8f3ee39ca9e5f6602557c29ff86803a9d180f56` |
| `c8_rodada_nova_volta.sql` | `16fe7c0235900c809464979d87e26fe0e081b06a3d4bffc4fca5758a6bf4b6a9` |
| `conferir_rodada_nova.sql` | `6b28eea750094fd5c15fee4839ccdfd2f2954d6bb1a38debe43cd44d95c05b31` |

md5 dos corpos: `c8_dispensa` `b6817eb2…` → `9e9d137f6b28aeb83f0025931e83e040`; `c8_foco` `166397a4…` → `155e8695c9c054adca150446091b7788`; `c8_vigente` `a83d3826c3b3a07139237d59a6fed319`; `c8_rodada` `138e1a67f37e7ae238957f5b0d1aec01`; `c8_nativos_passo` `3313d3e23c0bcb759b450b0140c4d2ea`.

## Limites e pontos para o D3
1. **O HML não foi lido**, e o parecer em `solutions-tests` também não (fora do ambiente da rotina): parti da nota 29. O md5 esperado de `c8_parecer` e o de `c8_foco` vêm do repositório; quem prova é o passo 2.
2. **Decisão a confirmar: os 60 minutos.** Um CORRIGIR sem ninguém corrigindo passa a esperar até 60 min pela cobrança. `c8_curso_min` (0 a 240) muda isso; com 0, só uma ordem viva segura.
3. **Não conserta o que já reabriu.** Se o vigia já reabriu o item do revisor, a dispensa não volta: o item segue o caminho antigo.
4. A rodada nova é provada pela Central, não pelo retorno nativo: ordem emitida pela Joana depois de `executada` não entra na trilha nativa. Por isso o veto é conferido direto na intenção do titular.
5. O PTS segue mostrando `executada` da primeira entrega. A rodada nova só aparece na cadeia se `c8_rodada` for chamada, à mão ou pelo passo geral.
6. Rodada nova em outro repositório ou de outro executor não é coberta: precisa de autorização própria.
7. CORRIGIR fora do formato admitido continua sem efeito (P16). O remédio é o auditor usar o cabeçalho.
8. Depois de instalado, as conferências de `rodadas/`, `revisor/` e `fechamento/` acusam as funções trocadas. É esperado.
9. Laboratório em PG16. Quem escreveu o delta escreveu os testes. A auditoria é do D3.

`sql/*.sql` são gerados por `sql/montar.py`; as funções estão em `sql/funcoes.parte.sql`.
