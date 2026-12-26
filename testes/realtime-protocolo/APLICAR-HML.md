# Joana rápida 1.2.1 (D8, 7ed9025) no HML: aplicar e voltar

Parecer D3 `44f551b`: APTO. Preparado pelo D1 em 26/12/2026. **Aplicar só com autorização do Renato.**

Este ramo parte de `main` e traz só `paineis/estudio-joana-rapida.js` (idêntico ao de `7ed9025`, sha256 `424e86e2…`) e a prova `testes/realtime-protocolo/`.
Banco, tabela, RLS e permissões não mudam. Não dar leitura a `anon`.

**Aplicar:** fazer o merge deste ramo em `main` (o site publica de `main`). O cache do GitHub Pages pode levar até 10 min.

**Teste individual, depois de publicar:**
1. Conferir que o site serve a versão nova: em `paineis/estudio-joana-rapida.js`, `const VERSAO = "1.2.1"`.
2. No projeto de teste, abrir **duas conversas seguidas** com a Joana e mandar uma mensagem em cada uma. A resposta tem de aparecer sem recarregar.
3. Nos registros do banco do HML, contar `invalid column for filter protocolo` a partir do horário da publicação: tem de ser **0** (R-2).

**Voltar:** reverter o commit do merge em `main` (o módulo volta à 1.2.0). Nada mais depende dele.

Regressão da tela neste ramo: conversa-limpa 6, d5-integrado 2, historico-caixa 28, nova-conversa 4, prévia 7, ida-e-volta 3 = 50/50.
A prova com o Realtime verdadeiro (`rodar.sh`) precisa do Docker Hub, bloqueado neste ambiente; vale a do D3 (5/5 e 3/3) sobre o mesmo arquivo.
