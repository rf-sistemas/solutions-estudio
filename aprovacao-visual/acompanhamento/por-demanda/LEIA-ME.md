# Acompanhamento por demanda (D6, 21/12/2026): prévia para aprovação

Pedido da Joana (Coordenação Geral), via Renato. É a evolução do acompanhamento, agora **por demanda**, e reaproveita o que já existe: o núcleo do painel D1–D8 (`../acompanhamento-core.js`), as sessões manuais (`SESSAO-MANUAL/1`) e as mesmas fontes do resumo automático. O **painel D1–D8 aprovado não foi alterado** (`../index.html` está intacto). Esta vista é uma página própria, `por-demanda/index.html`.

## O que cada demanda mostra (sempre com a fonte e o horário)

| Campo | De onde vem |
|---|---|
| Responsável atual | Ordem aberta na Central ou sessão manual aberta que cite a demanda. Sem isso, aparece rotulado como "último registro", "etapa de validação", "coordenação" (conversa pelo Estúdio), "indicado" (distribuição registrada pela Joana) ou "sem responsável". Auditor (D3/D5) com trabalho aberto conta como revisão. |
| Data e horário de início | Registro da demanda + **1º registro de trabalho**: fase escrita pelo próprio agente, início de sessão ou commit que cita a demanda |
| Etapa atual | `demandas.status`, mostrado como passo X de 5, **sem percentual**. Se o status ficou em "registrada" mas já há trabalho, aparece um aviso para atualizar o status. |
| Tempo em execução | Desde o 1º registro de trabalho. Encerrada mostra "durou…"; sem início, mostra "sem registro de início". |
| Última atualização | O registro mais novo de qualquer fonte: demanda, histórico, Central, sessão ou commit |
| Dependências e impedimentos | Atuais: ordem impedida e sessão impedida ou aguardando. Do histórico: bloqueios e **condições de início** ("somente após…"), rotulados como registro. |
| Entregas realizadas | Conclusão na Central (`ENTREGA:`), conclusão de sessão e commit que cita a demanda (rotulado "envio ao ramo, não é aprovação") |
| Auditoria e correções | Commits/ordens/sessões do D3 e do D5 (apto / não apto). Correção = commit de correção **depois** do parecer. `public.auditorias` não liga achado a demanda, por isso fica fora. |
| Aprovação pendente | Status "aguardando validação", ou pedido de aprovação no histórico ou na entrega mais novo que a última aprovação registrada |
| Próxima ação | Sugestão por regra, com quem e por quê: impedimento > correção > aprovação > responder mensagem > designar > confirmar se continua > conferir atraso > … **Nunca vira ordem.** |

## Sinais

- **Esquecida**: aberta e sem registro de **nenhuma** fonte há mais que o limite. O padrão é 72 h, e na tela dá para escolher 24 h, 48 h, 72 h ou 7 dias (`localStorage sol-d6-dem-esquecida`). É para conferir; não diz que a demanda foi abandonada.
- **Atrasada**: só quando uma fonte informa prazo (prazo da demanda, `prazo_execucao_min` do agente na Central, sinal combinado da sessão). Sem prazo, aparece "atraso não calculável".
- **Sem responsável**: aberta, sem ordem ou sessão, sem trabalho registrado e sem distribuição registrada.
- Também: impedida, aguardando aprovação, correção pendente, mensagem sem resposta.

## Arquivos e testes

- `demandas-acompanhamento.js`: núcleo (UMD `AcompanhamentoDemandas`), com `montar(entrada, {esquecidaH})` e `resumoParaJoana()` no formato `ACOMPANHAMENTO-DEMANDAS/1`.
- `index.html`: a vista. Tem filtros por sinal, cartões, detalhe (toque, teclado, Esc), resumo para copiar e limite de "esquecida". No Estúdio, recebe a mesma mensagem `acompanhamento:entrada` da ponte do painel.
- `teste/demandas.test.cjs`: 19 testes. `teste/demandas-e2e.mjs`: 10 testes no navegador (Galaxy Tab paisagem/retrato, Dell notebook/tablet). `teste/mutacoes-demandas.mjs`: 28/28 mutações mortas.
- A prévia usa o instantâneo real (`../gerar-instantaneo.mjs` agora lê também `demandas-eventos.json`, com os textos resumidos). O instantâneo **não** vai ao repositório.

## Para ligar no Estúdio (decisão do D7, depois da aprovação)

É só um item de menu que abre `por-demanda/index.html` com a mesma ponte (`acompanhamento-no-estudio.js`). A leitura real precisa que a ponte entregue também `demandas[].eventos` (histórico da demanda). Nada foi integrado e nada foi mudado no D7.
