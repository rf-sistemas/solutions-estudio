# D6 · capacidade: 200 acionamentos por agente em 24 horas

**Laboratório, 26/12/2026. Nada foi aplicado, ligado ou publicado. Nenhum modelo de IA foi chamado.** Base: `2f786db`.

O relatório com conclusões e recomendações foi entregue ao Renato em documento separado. Aqui ficam o código e as evidências.

| Arquivo | Para quê |
|---|---|
| `rodar.sh` | monta tudo do zero e roda; aceita filtro, ex.: `rodar.sh ^B3` |
| `sim.mjs`, `base.mjs`, `cenarios.sh` | o dia simulado e a lista dos 59 dias |
| `disputa.mjs` | D1 e D2 disputando com 60 conexões, e três defeitos plantados |
| `custo-fila.mjs` | tempo para emitir conforme o histórico cresce |
| `fila-rapida.proposta.sql` | proposta para D1 e D4: mesma resposta da fila, sem o custo quadrático |
| `trava-por-tarefa.lab.sql` | proposta: uma execução viva por tarefa |
| `abrir-limites.lab.sql` | abre os limites só no laboratório |
| `evidencias/` | `resumo.txt`, um JSON por dia, saídas da disputa e do custo, duas listas de ordens |

**Real:** o SQL da Central (o conjunto D1+D4 do laboratório do D7), com assinatura da janela conferida pelo banco. A função da fila tem o mesmo hash da que está no HML.

**Simulado:** agentes, `/fire` (com os limites publicados de 30 por hora por rotina e 100 por hora na conta), relógio, passkey e o despachante, que emite, espera e reemite como a Joana faria. As durações são sorteadas dos decis medidos no HML para o D1 em 26/12; o D2 usa os mesmos, porque só tem uma ordem medida.

**Fora do teste:** função da Central por HTTP, ponte pelo GitHub Actions, sessões reais do Claude, conector da Joana e consumo do plano.

- Os dias usam `fila-rapida.proposta.sql` para rodar mais depressa. Com a função de hoje, o dia B1 (semente 1) saiu idêntico, ordem a ordem.
- "Várias sessões por agente" é simulado como vários canais por desenvolvedor (`dev1-claude`, `dev1-claude-b`...), porque a Central só permite uma sessão por canal.
- A vigia dos cenários é do simulador: cancela a ordem com 30 minutos sem sinal e emite outra. A vigia do D7 cobre só D4 a D8.
