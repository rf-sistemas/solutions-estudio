# Ponte dos agentes (OD 015 · M-04 / M-02)

Os agentes falam com o registro de homologação (pts-hml) **com a própria credencial**, por este ramo, sem SQL de administrador.

1. O agente grava `ponte/pedidos/<id>.json` (sem segredo) e faz o push neste ramo.
2. O workflow `ponte-agentes.yml` sela a chamada com os segredos do agente (`PTS_<AGENTE>_TOKEN` e `PTS_<AGENTE>_HMAC`, em Settings → Secrets and variables → Actions) e envia.
3. A resposta volta como `ponte/respostas/<id>.json`, com o endereço público da execução.

**Entrega (M-02):** os testes da entrega rodam no runner do GitHub com `deno test` **sem permissão nenhuma**
(sem rede, sem variáveis de ambiente). A saída vira evidência na tarefa, com o link da execução, então não depende do que o executor relata.

Pedidos: `{"id","agente","acao":"caixa"}` · `{"acao":"tarefa","tarefa"}` · `{"acao":"nota","tarefa","para","texto"}` · `{"acao":"entregar","tarefa","pasta","principal"}` (pasta em `ponte/entregas/`).

Custo zero: repositório público. Limite conhecido (homologação): quem tem escrita no repositório pode enviar pedido em nome de um agente com segredo cadastrado — a trilha fica no git (autor do commit) e no registro.
