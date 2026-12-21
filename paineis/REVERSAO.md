# Reversão da SOL v14 / v13, com o service worker (R-1 do parecer do D5 80c063d)

Desde a SOL v12, o site tem um service worker (`sw.js`) que **fica instalado nos aparelhos**. Ele só trata o
"Compartilhar" do Android e guarda prints no cache `sol-compartilhado-v1`. Reverter só o código **não** o desliga.
Com o `sw.js` fora do site (404), o navegador mantém o registro e o cache: é o teste R-02 do D5.

| Voltar para | O que fazer | Service worker |
|---|---|---|
| **SOL v13** (depois que a v14 for publicada) | `git revert -m 1 <merge da v14>` | Igual: a v14 não mexe no `sw.js` nem no `manifest.webmanifest`. |
| **SOL v12** | (`git revert -m 1 <merge da v14>`, se publicada) e `git revert -m 1 <merge da v13>` | Continua o mesmo (o `sw.js` da v12 não mudou na v13). Nada a fazer. |
| **SOL v11** | `git revert -m 1 <merge da v13>`, `git revert -m 1 aba1ad3`, `git revert -m 1 96b1317`. **No mesmo commit de publicação**, troque o `sw.js` pelo desligador: `git show <merge da v13>:paineis/sw-desligar.js > sw.js` | O desligador apaga o cache de prints, desregistra e recarrega as abas abertas. Deixe o `sw.js` desligador no site por umas duas semanas; depois ele pode sair. |

O script faz isso num ramo novo, sem push, merge nem publicação:

```
bash paineis/reverter.sh v13              # só mostra os passos (tira a v14)
bash paineis/reverter.sh v12              # só mostra os passos
bash paineis/reverter.sh v11              # só mostra os passos
bash paineis/reverter.sh v11 --executar   # cria o ramo reverter-sol-v11-<data> com os commits
```

Na hora, sem publicar nada: `EstudioModos.desligar()` e `EstudioPaineis.desligar()` no console devolvem o layout.

**Dados nos aparelhos.** A v13 grava a preferência de modo (`sol_modo_v1:*`) e os rascunhos pendentes (`sol_rascunho_v1:*`).
Numa versão anterior eles ficam sem uso. A v13 apaga os rascunhos ao Sair; a v12 e a v11 não sabem apagá-los.
Por isso, antes de reverter, cada pessoa deve Sair do Estúdio no próprio aparelho. Os dados do D6 (`sol-d6-*`) também
são apagados pelo Sair da v13.

**Dados que a v14 grava a mais:** `sol-ditado-v1@<pessoa>` (preferência "ligado" da pessoa: o Sair da v14 a GUARDA; só a autorização externa é apagada — correção do parecer D5, V14-4) e `sol-ditado-dono-v1` (ditado por pessoa),
`sol_rascunho_guarda_v1` (rascunho guardado na sessão vencida, 30 min), `sol_anexos_subidos_v1` (sessionStorage, anexos já subidos)
e o IndexedDB `sol-comparacao` (comparação do D6). Numa versão anterior eles ficam sem uso; `sol-ditado-v1@<pessoa>` não é lido
pela v13, então o ditado volta a ser do aparelho (como era na v13).

**Antes da publicação** nada precisa ser revertido: a v14 está só no ramo `claude/d7-sol-v14`.

**Conferência depois de publicar:** `rf-versao` no endereço oficial; `/sw.js` com o texto do desligador, só na volta à v11;
em um aparelho que já tinha o Estúdio, `navigator.serviceWorker.getRegistrations()` vazio depois da segunda visita.
O teste `testes/parecer-d5/parecer.test.mjs` (R-1) prova o desligador em laboratório.


## Etapa 7 do D6 (ramo `claude/d7-etapa7-v14`, depois de publicada)

- Reverter: `bash paineis/reverter.sh v14` (mostra) e `--executar` (cria o ramo e o commit; publicar é decisão do Renato).
  Se o merge não tiver "etapa 7" no título, passe `MERGE_E7=<merge>`. Só o D6: `git apply -R aprovacao-visual/integracao/sol-v14-correcoes.patch`.
- Dados que a etapa 7 grava a mais: `sol_aprovacao_v1:<pessoa>:<proj>:<pedido>` (Aprovar; apagado no Sair), IndexedDB `sol-d6-armazem`
  (imagens e áudios da marcação; apagado no Sair) e `sol-d6-estudio-atalhos-v1:<pessoa>` (atalhos da pessoa; FICA depois do Sair, E7-7).
  Na v14 eles ficam sem uso. Antes de reverter, cada pessoa deve Sair.
- **Ressalvas da etapa 7 (P-04 e R-01 do D5, D6 `claude/d6-ressalvas-e7`).** Se o merge delas estiver no main (achado por "ressalvas da etapa 7",
  ou `MERGE_E7R=<merge>`), `reverter.sh v14` reverte esse merge PRIMEIRO e depois a etapa 7. Em seguida cria o commit
  "compatibilidade de reversão": 1 arquivo (`aprovacao-visual/ressalvas-e7/reversao-v14.js`) e 1 linha em `index.html` e em
  `aprovacao-visual/prototipo/index.html`. Com ele, na v14: as imagens grandes e os áudios guardados pela etapa 7 abrem (R-01) e,
  a cada abertura, saem as aprovações `sol_aprovacao_v1:*` e o que ninguém mais usa no `sol-d6-armazem` (o Sair da v14 recarrega a página).
  A árvore fica igual à 96ee6e3 + esse commit (+ o que entrou no main depois e não é etapa 7). `COMPAT_V14=0` volta à v14 pura.
  Só as ressalvas: `git revert -m 1 <merge das ressalvas>` (ou `git apply -R aprovacao-visual/ressalvas-e7/sol-v15-ressalvas-e7.patch`).
- `reverter.sh v13` agora recusa concluir "não há o que reverter" quando o main está numa versão mais nova e o merge da v14 não é achado
  pelo título (parecer D5, V14-4): pede `MERGE_V14`.

## SOL v16 (D7, 21/12)
- **Voltar da v16 para a v15:** `git revert -m 1 <merge do PR nº 14>`. O resultado fica idêntico ao main anterior: v15, Joana e tela de assinatura. Isso foi conferido em laboratório.
- **Voltar para a v14:** `bash paineis/reverter.sh v14 --executar` reverte nesta ordem:
  1. a v16 (`MERGE_E7R`, pelo título "ressalvas da etapa 7");
  2. a Joana (`MERGE_JOANA`, PR nº 13, montada sobre a etapa 7);
  3. a etapa 7;
  4. a compatibilidade R-01 do D6.
- A busca dos merges agora usa `--first-parent`. Sem ele, o merge interno do ramo da Joana (que cita "etapa 7") era confundido com o merge da etapa 7.
- Laboratório: com `COMPAT_V14=0`, o resultado é 96ee6e3 + tela de assinatura.
