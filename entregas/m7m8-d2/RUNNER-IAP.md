# Runner de testes da IA própria (RUNNER-IAP/1) — decisão do D1 (spec IAP 3765669, A2.5)

## Decisão
**Workflow no próprio repositório da IAP (`rf-sistemas/ia-propria-solutions`), disparado só manualmente/pela API no `main`.**
O runner do Estúdio lendo o ramo da IAP foi descartado: o Estúdio é público, então os logs mostrariam o código privado da IAP,
e ele precisaria de um token novo para ler um repositório privado.

## Como funciona
- `entrega-testes.yml` fica no `main` da IAP. O disparo é `workflow_dispatch` com `ordem` e `commit`, sempre no `main`. Assim o GitHub usa o arquivo do `main`, e o ramo entregue não consegue trocar o runner nem forjar o resultado.
- O script `runner/entrega.mjs` (também do `main`):
  - R1: confere o formato e se o checkout é exatamente o commit pedido;
  - R2: confere se o commit está em `entrega/<ordem>` (mesma regra do M8);
  - R3: roda comandos FIXOS — `npm ci --ignore-scripts`, `node --test` nas suítes `testes/`, `testes/maestro/` e `estacao/testes/`, e `deno check` das funções. O `package.json` da entrega não decide nada;
  - R4: suíte vazia, falha, erro de instalação ou falta de `package-lock.json` reprovam;
  - R5: `resultado-runner.json` traz a árvore do commit e o SHA-256 da saída e do JUnit.
- Segurança: só leitura (`contents: read`), sem segredo, sem OIDC, `persist-credentials: false`, entradas só por variável de ambiente, `pipefail`, prazo de 15 min.
- Evidência: artefato de 30 dias `runner-iap-<ordem>-<commit>`. Na entrega MAESTRO/1 (M9), o D2 cita a URL da execução e os dois SHA-256, e o D3 baixa e confere.

## Custo
- O repositório é privado, então cada disparo consome minutos do plano de Actions (GitHub Team, 3.000 min/mês).
- Medição local da suíte da v0.1.18: 260/260 em ~5,5 min. Somando a preparação, a estimativa é de ~7 min por disparo.
- A medição da nota 220 projetava ~2.779 min/mês **com** o filtro I-0b, ou seja, sobra pouco.
- Por isso o disparo é manual, um por commit entregue, e nunca a cada push.
- Antes do 1º disparo: confirmar o limite de gasto US$ 0 (I-0/R-9), para que o excesso **pare** em vez de cobrar.

## Testes (locais, repositório simulado)
- `runner-iap.test.mjs`: 7/7.
- Mutações: script 5/5 e workflow 5/5.
- A mutação "ignorar a saída dos passos" é mascarada pelas regras R4 (sem instalação não há teste, e suíte vazia reprova) e ficou fora da lista.
