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

## Delta 18/12 (noite) — RN-1, RN-2, RN-3 e teto de 20 disparos/mês (parecer D3 a0a3dac)
- **Teto (RN-C):** passo `Teto mensal` antes de qualquer trabalho pago. Ele lista as execuções do workflow pela API e para com 20 disparos manuais no mês (UTC), sem contar a execução atual (`runner/teto.mjs`).
  - **Isso acrescenta `actions: read` ao token do job.** É só leitura e serve só para listar execuções; o token aparece só nesse passo. Sem isso o teto não é automático.
  - Se a lista vier ilegível, o passo para (falha fechada).
- **RN-1/RN-2:** `conferir-execucao.mjs` é a conferência que o D3 roda antes de aceitar a evidência na M9. Confere `path`, `event = workflow_dispatch`, `head_branch = main`, `head_sha` = main auditado, `success`, o SHA-256 dos 3 arquivos citados, ordem e **commit da entrega** (RN-2) e a execução amarrada ao resultado.
- **RN-3:** prazos internos de 4 + 7 + 1 = 12 min, contra 15 min do job. O `resultado-runner.json` sempre sai.
- **Testes:** runner 10/10; mutações: script 5/5, workflow 7/7, teto 3/3, conferência 9/9. Retirada como equivalente a "lista ilegível passa": sem lista, o script quebra e para do mesmo jeito.
- Antes do 1º disparo: confirmar o limite de gasto US$ 0 (R-9) e medir o consumo do 1º mês.

## Delta 18/12 (noite 2) — teto operacional aprovado pelo Renato (parecer D3 d35965f)
- **Teto inicial: 10 disparos por mês** (antes 20). O workflow para no 11º, antes de gastar minutos.
- **Concorrência global** (`group: entrega-testes`, `cancel-in-progress: false`): um disparo por vez no repositório. Fecha a corrida de dois disparos de ordens diferentes que passariam juntos do teto (obs. do D3).
- Testes: runner 10/10; mutações do workflow 10/10 (WM8 teto 20, WM9 concorrência por ordem, WM10 cancelar o que roda).
