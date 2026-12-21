# C-7 com anexos — recuperação segura depois de falha de conexão (D8)

Ordem da Joana de 21/12/2026 21:52Z ("Continuidade da correção C-7"). Ramo isolado `claude/d8-encaixe-c7-anexos`, a partir de `dbdacd9`.
Só o encaixe do D8 mudou (`encaixe-sol/sol-canal-joana.js`). Nada do D1, D4, D5, D6 ou D7 foi alterado. Dados e imagens fictícios. Sem implantação, merge ou despesa.

## O problema (achado na integração D1 × D4 × D7)

O reenvio automático da primeira C-7 mandava de novo **só o texto**: a mensagem que tinha imagem chegava à Joana sem a imagem e era dada como entregue.

## A correção (regras)

1. **Nenhuma mensagem sai sem o anexo.** O envio guardado leva o texto e os metadados dos anexos (nome, tipo, tamanho, SHA-256). Antes de reenviar, o encaixe confere se tem os bytes de cada anexo, com o mesmo SHA-256. Se faltar um, não envia nada e devolve `precisa_anexar` (código 428).
2. **Os bytes não ficam no aparelho.** Ficam só na memória da página aberta, por no máximo 30 minutos, e são apagados na troca de usuário. Nada vai para localStorage, sessionStorage, IndexedDB ou Cache Storage. O envio guardado expira em 24 h.
3. **Aviso claro.** Na queda: "O anexo (nome) só fica nesta página: se ela for fechada ou atualizada antes de a rede voltar, será preciso anexar de novo." Depois de fechar ou atualizar, uma faixa fixa (`#solJoanaReanexar`, `role=alert`) diz "Mensagem não enviada: falta anexar de novo “nome”… Por privacidade a imagem não fica guardada no aparelho: anexe o mesmo arquivo e toque em Enviar com o mesmo texto", com o botão Descartar.
4. **Reanexar.** O mesmo texto com o mesmo arquivo usa a mesma chave (o D4 não duplica). O mesmo texto com outro arquivo substitui o guardado antigo (não ficam dois).
5. **Por pessoa.** `pendentes()`, `retomar()` e o reenvio automático só tratam os envios da pessoa da sessão atual. O que outra pessoa deixou guardado no aparelho não aparece e não sai com outro login.
6. **Sem duplicidade.** Há uma única tentativa em curso por chave. O que foi entregue nesta página fica marcado na memória por 10 min, e um toque repetido ou um aviso "online" a mais devolve o mesmo protocolo. Uma chave que já não está guardada não é reenviada.

API: `SolCanalJoana.descartar(chave)` (novo); `pendentes()` passa a trazer `precisa_anexar` e `faltam`. O evento `sol-canal-joana:reenvio` continua como estava.

## Evidências (laboratório D1 × D4 × D7, `integracao-d1d4d7/teste/anexos-c7.test.mjs`)

Página do D7 @ee266bf sem troca, a não ser este encaixe. Rota e banco do D4 v5.4 @c7ad67c. Cada cenário confere no banco (`estudio_joana.eventos` + `estudio_joana.anexos`) que cada mensagem chegou uma vez e com o anexo de mesmo SHA-256. Também confere que não há bytes de imagem no aparelho.

| Cenário da ordem | Teste | Resultado (v4 / v54) |
|---|---|---|
| base | E-00 com rede, texto + imagem juntos | ✔ / ✔ |
| 1. Queda durante o envio de imagens | E-01 nada chega; aviso com o nome do arquivo; a rede volta → 1 mensagem com a imagem | ✔ / ✔ |
| 2. Queda depois de um envio e antes do outro | E-02 (a) o anexo sobe e a mensagem cai: não é dada como enviada; volta 1 vez com o anexo. (b) o servidor grava e a resposta se perde: o reenvio não duplica | ✔ / ✔ |
| 3. Fechar e reabrir o navegador | E-03 o texto puro volta sozinho; a mensagem com imagem NÃO sai; faixa pede o arquivo; `retomar()` devolve `precisa_anexar`; reanexado → 1 vez | ✔ / ✔ |
| 4. Atualizar a página durante o envio | E-04 upload em andamento perdido; nada sai sem a imagem; outro arquivo com o mesmo texto substitui | ✔ / ✔ |
| 5. Volta da rede com várias pendentes | E-05 3 pendentes (texto, texto + imagem, texto) chegam na ordem, 1 vez cada, a do meio com a imagem | ✔ / ✔ |
| 6. Troca de usuário no mesmo aparelho | E-06 o Bruno não vê nem reenvia nada da Ana; a Ana volta → o texto dela sai com o login dela; a imagem pede reanexo; Descartar limpa | ✔ / ✔ |
| 7. Duplicidade no reenvio | E-07 rede volta + 5 avisos "online" + 2 toques em Enviar → 1 mensagem com a imagem | ✔ / ✔ |

A 1ª rodada achou uma duplicidade no E-07: um reenvio que chegava depois da entrega mandava o texto de novo, sem anexo. Foi corrigida (regra 6) antes da entrega.

Regressão: integrado I-01..I-12 com o encaixe novo 12/12 (v54); ensaio do encaixe na SOL v14 6/6; canal do D4 16/16.

Saídas: `saidas/encaixe-c7-anexos/` (`pagina-v4/`, `pagina-v54/`: relatório do `node --test` e `evidencias-anexos-c7.json` com avisos e linhas do banco; `regressao/`).

Rodar: `D8_TESTE=anexos-c7 D8_ENCAIXE=novo [D4_PAGINA=v54] bash integracao-d1d4d7/bin/rodar-integrado.sh <saida>`.

## O que o D7 precisa fazer para valer na SOL

- Trocar o arquivo do encaixe pelo deste ramo. O blob muda; ver SHA256SUMS.
- Tratar o evento `sol-canal-joana:reenvio`: limpar a caixa e mostrar o protocolo.
- Opcional: no aviso de falha, mostrar o `motivo` inteiro (ele já cita o anexo). Hoje o `aviso()` some em 3,8 s; a faixa fixa do encaixe cobre o caso de fechar ou atualizar.
- O D5 ("Reenviar agora") pode mostrar `precisa_anexar` / `faltam` de `pendentes()`.

## Limites

- Os bytes só existem enquanto a página está aberta. Por isso, depois de fechar ou atualizar, sempre é preciso anexar de novo (exigência de privacidade da ordem).
- O que já chegou ao servidor (o upload do anexo sem a mensagem) fica no bucket privado do D4, sem mensagem ligada. A limpeza é do D4.
