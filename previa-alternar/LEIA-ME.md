# Prévia: botão Pendente / Concluído (laboratório)

Ordem ORD-20261226-LABA9TD0 · tarefa TSK-20261226-ZS3GNA · pedido DEM-20261226-NMMYVVY7.

Página única com um item fictício e um botão que alterna o estado entre **Pendente** e **Concluído**.

- **Abrir:** `previa-alternar/index.html` direto no navegador, sem servidor nem internet.
- **Independente:** não usa arquivo, biblioteca ou serviço externo. A política de segurança da página bloqueia a rede.
- **Testar:** `node --test previa-alternar/testes/alternar.test.mjs` (Chromium pelo Playwright; `SALVAR_IMAGENS=1` refaz as telas).
- **Evidências:** `saidas/testes.txt` e as telas de computador, tablet e celular nos dois estados.

Limites: o estado não é gravado; ao recarregar, a página volta para Pendente. Não está ligada à Central nem à tela do Estúdio.
Nada foi implantado. Aguarda auditoria do D3 e decisão do Renato.
