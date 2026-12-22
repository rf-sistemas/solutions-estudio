# Evolução do contrato com o D8

O `DECISAO-MAESTRO/1` está **preservado**. O D8 não precisa mudar nada por causa desta entrega. `CONTRATO-D8.md` continua valendo; este documento só registra o que foi acrescentado e o que poderia vir depois.

## O que não mudou (provado nos testes K1 e K2)

- `cliente/decisao-cliente.mjs` é idêntico, byte a byte, ao da entrega `825bd24`.
- Mesmas rotas, mesmos campos de envio, mesmo texto assinado. Autorizar continua assinando a palavra `publicada`.
- Na resposta e em `situacao`, `resultado` da decisão visual continua `publicada` quando a publicação foi autorizada.

## O que foi acrescentado (campos a mais, que o D8 pode ignorar)

| Onde | Campo | Para que serve |
|---|---|---|
| resposta de `decisoes` | `estado` | `publicacao_autorizada`, sem dúvida de sentido |
| `situacao.decisoes[]` | `estado`, `tipo` (`visual` ou `tecnica`), `relatorio`, `relatorio_sha256` | idem |
| `situacao`, `conferir` | `publicacao {estado, aprovada_em, autorizada_em, iniciada_em, incorporada_em, publicada_em, main, site, pode_voltar, motivo_invalida, ...}` | leitura oficial (`ESTADOS.md`) |
| `conferir` | `aviso`, `alerta` | autorizada e já no `main`; ou no `main` **sem** autorização |
| rota nova | `POST /pts/v1/maestro/publicacao` | comprova a versão no `main` (`incorporada`) e no site (`publicada`) |
| `situacao` | `retiradas[]`, `inicios[]` | novo ajuste, desistência e início ([CONTRATO-RETIRADA.md](CONTRATO-RETIRADA.md)) |
| `situacao.publicacao` | `conteudo_no_main`, `mudou_depois_do_inicio` | o `main` ainda tinha o conteúdo aprovado; parecer ou entrega nova depois do início |
| `retirada/*` | tipo `interromper` | o Renato encerra, com assinatura, um início que ficou parado |
| rotas novas | `/maestro/retirada/apresentar`, `/maestro/retirada/decisoes`, `/maestro/publicacao/iniciar`, `/maestro/publicacao/interromper` | contrato complementar, à parte |

Duas frases do `CONTRATO-D8.md` ficaram desatualizadas por dentro, sem efeito para o D8. Seção 7, item 5: a Central agora guarda `publicacao_autorizada`, não `publicada`. Seção 10: ramo apagado **depois** da junção de um commit autorizado não derruba mais a autorização.

**Mudança de sentido:** em `publicacao.estado`, `publicada` queria dizer "no `main`" na entrega `f977c0e`; agora quer dizer "no site". O valor `incorporada` é novo. Nada disso chegou a ser implantado. Na entrega das correções RT, `incorporada` passou a registrar só que o commit está no `main`; se o conteúdo ainda é o aprovado fica em `conteudo_no_main`.

**Mudança de comportamento:** autorizar com a tarefa travada por limite agora é recusado com 409 e o motivo; o Renato decide o limite antes.

**Recomendação ao D8:** ao mostrar a situação, ler `publicacao.estado`. A palavra `publicada` em `resultado` significa apenas "autorizada".

## Por que a palavra assinada não foi trocada agora

A assinatura cobre `resultado:"publicada"`. Trocar a palavra exige mudar a tela do D8 e o servidor no mesmo instante. Por isso a Central guarda na custódia a palavra **assinada** e grava como estado `publicacao_autorizada`. A troca vale só para esse par exato; qualquer outra diferença entre o assinado e o gravado continua sendo acusada pela conferência independente (testes E2 e E3).

## Evolução possível: DECISAO-MAESTRO/2 (não implementada)

1. Assinar `publicacao_autorizada`, como o contrato técnico já faz.
2. `resultado` e `estado` passam a ser iguais.
3. Retirar `proposta`, que hoje é aceito e ignorado.
4. Servidor aceitando `/1` e `/2` durante a troca; `/1` só sai quando o D8 confirmar.

Depende de acordo entre D8, D3 e coordenação. Não é necessária para homologar.
