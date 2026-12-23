# Parecer final do D1: delta da coordenação (demanda 41)

Ordem ORD-20261223-2K4F58DL · tarefa TSK-20261223-PYGHAP · 23/12/2026 · sessão 38798ad6-f1c2-528a-a484-9a96447174e3

## Veredito

| Versão auditada | Veredito do D1 |
|---|---|
| `b01541da1433a03fe07b4eaf30e9e93579e8085d` (consolidado) | **Confirmado**: junção F-6, aceite de D4 a D8 no código e a volta |
| `f5991f3114759c0151263e6dbec10b04d9cff271` (integrada, com a interrupção) | **Um impeditivo, IMP-1**: a listagem da custódia passa a poder omitir uma ordem. A correção é de uma linha, no arquivo do D4 |

Este parecer não substitui a auditoria independente do D3 e não libera implantação.

## IMP-1: a custódia deixa de ver uma ordem cujo tipo foi trocado (dono: D4)

- **Onde:** `coordenacao-d4/sql/d4_coordenacao.sql`, função `pts_hml.d4_co_custodia`, lista `ordens`. O delta acrescentou `and o.tipo <> 'controle'` para toda ordem, inclusive a que está vinculada à proposta em `d4_co_ordens`.
- **Efeito:** quem administra o banco apaga a autorização assinada e troca o `tipo` da ordem para `controle`. O conferidor do D1 responde "íntegra". É esse tipo de adulteração que a conferência C-9 existe para acusar.
- **Prova** (ordem emitida e ainda não acionada, conferidor oficial do D1):

| Passo | `b01541d` | `f5991f3` | `f5991f3` + proposta |
|---|---|---|---|
| ordem legítima | íntegra | íntegra | íntegra |
| autorização apagada | acusada | acusada | acusada |
| e o tipo trocado para `controle` | acusada | **íntegra, 0 ordens listadas** | acusada |

- **Alcance:** exige acesso de administrador ao banco. Se a ordem já foi acionada, o custo lançado ainda denuncia o caso ("CUSTO SEM AUTORIZAÇÃO VÁLIDA").
- **Correção proposta:** `proposta-ao-d4-custodia-tipo.patch`. O filtro de `controle` fica só para a ordem achada pelo texto, que era o motivo dele (CO-54). Com ela passam CO-37 e CO-49 a CO-54 (7/7). O defeito plantado I12 procura o trecho antigo e precisa ser atualizado junto.
- Não editei os ramos integrados.

## O que foi confirmado

**Junção F-6 com o main `9c1c9fe`**
- A `9c1c9fe` é ancestral da `b01541d` e da `f5991f3`. Nenhum arquivo do main foi apagado.
- Dos arquivos que o main mudou desde a base comum (`7529fda`), só `custodia/conferir.mjs` difere. É a versão D1-CUSTODIA/2 do D1, a escolhida na resolução.
- `index.html` e `homologacao.html` da `b01541d` são idênticos aos do main.
- Na custódia, a junção só acrescentou os arquivos que vieram do main. Os 28 hashes de `custodia/SHA256SUMS-D1-RT4` conferem na `f5991f3`.

**D4 a D8 como executores, só no código**
- Antes do SQL, D4 é recusado. Depois, D4 a D8 e D1 são aceitos; D3, D9 e revisor igual ao executor continuam recusados.
- A volta devolve a função e as permissões idênticas, mantém as tarefas já criadas e pode ser repetida. Reaplicar também não muda nada.
- Os dois scripts recusam uma `pts_hml_joana` diferente da esperada.
- Aceitar o executor não liga canal nem habilita agente.

**PIL-03 e ponte**
- `aviso-imediato/`, `paineis/estudio-aviso.js`, `ponte/v2/`, `custodia/ordens-core.mjs` e `docs/acionamento/dev1-rotina.md` são idênticos nas três versões.
- A `f5991f3` acrescenta três linhas ao `index.html`, sem tocar nas do PIL-03. A porta nova está com `data-ligado="0"`.
- Interromper grava a fase `cancelada`, que o PIL-03 não lê: não nasce aviso novo. Um impedimento anterior passa a constar com a ordem cancelada.

**Contrato do D1 na interrupção**
- O texto assinado pela tela é igual ao canônico do D1, e `ordens-core.mjs` aceita a ordem.
- A interrupção usa a classe `cancelar` que a Central já tem. Depois dela, a ordem sai da fila do agente, a conclusão recebe 409 e a cadeia de fases segue íntegra.

## Observação, não impeditiva

**OBS-1.** O gatilho novo `d4_co_guarda_fase` recusa a conclusão que disputa com a interrupção usando o código `D4C01`. A função `pts-hml` não conhece esse código (`erroBanco`) e, pela leitura do código, responderia 500 "falha interna" ao D1 em vez de 409. Nada é gravado errado e só ocorre nessa disputa. Sugestão: tratar `D4C01` como 409 quando a `pts-hml` for alterada.

## Testes nesta sessão, sobre a `f5991f3`

Postgres 16 descartável, chaves de teste.

| Suíte | Resultado |
|---|---|
| D1: atos, passkey, janela, fechamento, coordenação | 7/7, 11/11, 6/6, 4/4, 5/5 |
| D1: portão do D3 e RT-4 | 11/11 e 6/6 |
| D1: volta conjunta | idêntica |
| Roteiro de ida e volta do D4 | 32/32 |
| Coordenação do D4 | 54/54 |

As suítes existentes passam mesmo com o IMP-1: nenhuma testa a troca de tipo.

## Limites

- **LM-08:** não repeti a conferência. A aprovação citada (`cf97fd2`) não está neste repositório e não pude abri-la. A suíte da passkey rodou por ser dependência do delta.
- Não encontrei neste repositório parecer anterior do D1 sobre este delta.
- Não acessei o HML: não confirmei que a `pts_hml_joana` de lá é a esperada pelo script.
- Não repeti os defeitos plantados do D4 nem os testes de tela do D7 e do D8. Não testei passkey real.
- Nada foi implantado, ativado, mesclado ou gasto.

Sondas e saídas nesta pasta. Para repetir: `bash sonda-executores.sh <checkout>` e `bash sonda-custodia-e-interrupcao.sh <checkout>`.
