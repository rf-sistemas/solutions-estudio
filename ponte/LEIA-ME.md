# Ponte dos agentes v2 (OD 016)

- O código que tem os segredos fica no ramo **main** (`ponte/v2/executar.mjs` e `.github/workflows/ponte-agentes.yml`).
  Este ramo só tem pedidos, entregas e respostas, mais um "sinal" sem segredo.
- **Pedido** = `ponte/pedidos/<id>.json`, assinado pelo agente com Ed25519. A chave privada fica só na sessão do agente.
  Para gerar: `node ponte/v2/agente.mjs pedir <pasta deste ramo> <agente> '<json>'` (a ferramenta está no main).
- O pedido vale 30 minutos e cada id é processado uma vez (`ponte/processados.txt`).
- **Resposta** = `ponte/respostas/<id>.json`, com a situação pública e o conteúdo cifrado para o agente (`agente.mjs ler`).
- **Entrega**: só arquivos regulares do primeiro nível da pasta. Link simbólico e subpasta são recusados.
  Os testes rodam numa cópia limpa.
- As respostas da v1 (texto aberto) foram retiradas deste ramo (B-13). Elas continuam no histórico do git.
