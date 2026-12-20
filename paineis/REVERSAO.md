# Reversão da SOL v13, com o service worker (R-1 do parecer do D5 80c063d)

Desde a SOL v12, o site tem um service worker (`sw.js`) que **fica instalado nos aparelhos**. Ele só trata o
"Compartilhar" do Android e guarda prints no cache `sol-compartilhado-v1`. Reverter só o código **não** o desliga.
Com o `sw.js` fora do site (404), o navegador mantém o registro e o cache: é o teste R-02 do D5.

| Voltar para | O que fazer | Service worker |
|---|---|---|
| **SOL v12** | `git revert -m 1 <merge da v13>` | Continua o mesmo (o `sw.js` da v12 não mudou na v13). Nada a fazer. |
| **SOL v11** | `git revert -m 1 <merge da v13>`, `git revert -m 1 aba1ad3`, `git revert -m 1 96b1317`. **No mesmo commit de publicação**, troque o `sw.js` pelo desligador: `git show <merge da v13>:paineis/sw-desligar.js > sw.js` | O desligador apaga o cache de prints, desregistra e recarrega as abas abertas. Deixe o `sw.js` desligador no site por umas duas semanas; depois ele pode sair. |

O script faz isso num ramo novo, sem push, merge nem publicação:

```
bash paineis/reverter.sh v12              # só mostra os passos
bash paineis/reverter.sh v11              # só mostra os passos
bash paineis/reverter.sh v11 --executar   # cria o ramo reverter-sol-v11-<data> com os commits
```

Na hora, sem publicar nada: `EstudioModos.desligar()` e `EstudioPaineis.desligar()` no console devolvem o layout.

**Dados nos aparelhos.** A v13 grava a preferência de modo (`sol_modo_v1:*`) e os rascunhos pendentes (`sol_rascunho_v1:*`).
Numa versão anterior eles ficam sem uso. A v13 apaga os rascunhos ao Sair; a v12 e a v11 não sabem apagá-los.
Por isso, antes de reverter, cada pessoa deve Sair do Estúdio no próprio aparelho. Os dados do D6 (`sol-d6-*`) também
são apagados pelo Sair da v13.

**Conferência depois de publicar:** `rf-versao` no endereço oficial; `/sw.js` com o texto do desligador, só na volta à v11;
em um aparelho que já tinha o Estúdio, `navigator.serviceWorker.getRegistrations()` vazio depois da segunda visita.
O teste `testes/parecer-d5/parecer.test.mjs` (R-1) prova o desligador em laboratório.
