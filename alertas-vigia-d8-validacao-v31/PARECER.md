# Parecer · alertas da vigia com o conector v31 `2e536f5`, o pacote do D4 `8712f73` e o D7 `00b87bf`

> **Atualização de 26/12/2026:** os alertas ganharam ordens paradas e falhas de acionamento. Com a Edge v31: 19 de 19 interações (IV-17 a 19 novos), 10 de 10 de instalação e volta, 3 de 3 contraprovas novas (`evidencias/contraprovas-ordens-paradas.txt`). Nos casos antigos, a sessão simulada agora dá sinal a cada 30 min, como uma sessão que trabalha. Os números abaixo são os da entrega anterior.

D8 · 25/12/2026 · só laboratório: nada implantado, ativado ou gasto, e nenhum arquivo de outro desenvolvedor alterado. Atualiza o parecer da `c87b5ba`, que usava a vigia `a9b6654`.

**Resultado: COMPATÍVEL.** As duas ressalvas do parecer anterior que dependiam da vigia estão resolvidas.

| Conjunto | Resultado | Evidência |
|---|---|---|
| Interações com a Edge v31 real (IV-01 a 16) | 16 de 16 | `evidencias/interacoes.txt` |
| Instalação e reversão (IR) | 10 de 10 | `evidencias/instalacao.txt` |
| Contraprovas novas: vigia `ef74a75` ou alertas `9cc23f9` no lugar dos novos | 4 de 4 reprovadas, como deviam | `evidencias/contraprovas-00b87bf.txt` |
| Contraprovas da entrega anterior: vigia `a9b6654` ou alertas `0d7bad7` no lugar dos novos | 4 de 4 reprovadas, como deviam | `evidencias/contraprovas-ef74a75.txt` |

As cinco contraprovas anteriores continuam em `evidencias/contraprovas.txt` e não foram repetidas.

## O que mudou

1. **IV-10 atualizado.** Antes ele registrava o alerta falso. Agora prova o certo: com `MCP_ORCAMENTO`, 28 leituras e 26 escritas não geram alerta; 63 escritas de 90 geram um, com o conselho sobre escritas. Sem `MCP_ORCAMENTO`, a soma contra 60 continua valendo. A vigia `a9b6654` reprova exatamente no alerta falso.
2. **IV-13, novo.** Ordem da v31 que vence sem ser recebida: um aviso com texto próprio em cada canal, nenhum impedimento. Cancelar e emitir outra, como o texto manda, funciona e encerra o caso.
3. **IV-14, novo.** `MCP_ORCAMENTO` ligado sem os números na vigia: um aviso ao D1. Aplicado o `vigia_orcamento.sql` do D7, o caso se encerra e a medição volta.
4. **IV-15, novo.** Ordem da v31 já recebida, impedida com commit salvo, que volta à fila e vence: um aviso por canal, com o commit, sem dizer que nada foi feito.
5. **IV-16, novo.** Leituras e depois escritas em 70% na mesma hora: um aviso para cada, no mesmo caso e nos dois canais.

Dois testes do D7 (`limites-v31.mjs`) descrevem o comportamento da `9cc23f9` e precisam mudar com esta versão: o IV-23 procura "Alerta da vigia" e deve procurar "voltou à fila"; o IV-24 espera 1 aviso depois do segundo limite e 2 em 85%, e agora são 2 e 3. Não alterei os testes dele.

## Continua valendo do parecer anterior

- Validade assinada com as 2 horas, conclusão, recusa e impedimento depois do vencimento (IV-01 a 06).
- Uma ordem, um acionamento e um alerta com resposta perdida (IV-07). Um alerta para várias ordens (IV-09).
- Reversão em qualquer ordem, com o banco idêntico (IR-05 a 09).

## Ressalvas

1. A-3 e A-5, já aceitas, descritas no `ROTEIRO.md` do adaptador.
2. A auditoria do D3 está pendente para a vigia `00b87bf` e para esta versão dos alertas.
3. Não testado: homologação, ChatGPT real, envio real ao Galaxy, passkey real. ChatGPT, Google, o acionamento dos agentes e a passagem do tempo são simulados.

## Como repetir

Na raiz do repositório, com os commits citados disponíveis:

```
export DEPS=<pasta com npm i http_ece> DENO=<deno 2.1.4> DENO29=<pasta com o deno 2.9.10>
bash alertas-vigia-d8-validacao-v31/testes/instalacao.sh
bash alertas-vigia-d8-validacao-v31/testes/interacoes.sh        # ou com filtro: '^IV-05'
bash alertas-vigia-d8-validacao-v31/testes/contraprovas.sh        # NOVAS=1: só as quatro desta versão
```

Tudo é montado em pastas e banco descartáveis, apagados ao final.
