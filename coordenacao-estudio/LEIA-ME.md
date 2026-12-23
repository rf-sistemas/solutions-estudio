# Coordenação pela Joana, dentro da conversa do Estúdio

D7, 22/12/2026. Laboratório: sem PR, sem merge, sem publicação. Base: main 3a314c8. Contrato: D4 2ca9fc4.

- **Cartão da proposta**, junto da resposta da Joana: desenvolvedor, tarefa, limites, validade, texto completo e o andamento de cada item (execução, auditoria do D3, correção, nova auditoria, publicação).
- **Folha de decisão**: autorizar (assinatura sobre o texto exato), recusar, suspender e interromper a publicação (assinatura).
- **Faixa** acima da conversa, com o que espera o Renato.

No `index.html` entram só duas linhas (a folha de estilo e o módulo). Tudo fica desligado até o D8 entregar a porta: `CONTRATO-D8.md`.

| Arquivo | Papel |
|---|---|
| `coordenacao.mjs`, `coordenacao.css` | a tela |
| `nucleo.mjs` | as regras, sem tela nem rede |
| `contrato-d4/` | cópia exata dos clientes do D4 @2ca9fc4 |
| `previa/` | gerador da prévia e simulação; não é carregado pelo Estúdio |

## Testes

```bash
bash testes/coordenacao-estudio/rodar.sh       # regras e tela contra a rota, o SQL e a Central do D4, em banco descartável
node coordenacao-estudio/previa/gerar-previa.mjs /tmp/previa-nova
PREVIA=/tmp/previa-nova node --test testes/coordenacao-estudio/previa.test.mjs
```

A passkey dos testes é gerada na hora. Assinatura real e tablet físico não foram testados.
