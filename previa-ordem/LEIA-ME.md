# Prévia: acompanhar uma ordem (laboratório)

Ordem ORD-20261226-H96NM17H · tarefa TSK-20261226-VM2QF1 · pedido DEM-20261226-52MZKC29.

Página única que mostra uma ordem nas etapas **recebida**, **em execução** e **concluída**. Os dados são fictícios.

- **Abrir:** `previa-ordem/index.html` direto no navegador, sem servidor nem internet.
- **Usar:** botões Avançar, Voltar e Recomeçar. Para abrir direto em uma etapa: `#recebida`, `#execucao` ou `#concluida` no fim do endereço.
- **Independente:** não usa arquivo, biblioteca ou serviço externo e não grava nada. A política de segurança da página bloqueia a rede.
- **Testar:** `node --test previa-ordem/testes/previa.test.mjs` (Chromium pelo Playwright; `SALVAR_IMAGENS=1` refaz as telas).
- **Evidências:** `saidas/testes.txt` e as telas de computador, tablet e celular nas três etapas.

Limites: a passagem das etapas é simulada; a prévia não está ligada à Central nem à tela do Estúdio, e não mostra impedimento ou cancelamento.
Nada foi implantado. Aguarda auditoria do D3 e decisão do Renato.
