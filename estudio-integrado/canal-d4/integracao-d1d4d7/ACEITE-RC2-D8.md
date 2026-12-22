# Joana RC2 (D1 @a05bed8): aceite com ressalvas da parte do D8

Ordem da Joana de 22/12 (13:21Z), item 7. Validei só a **parte do D8** da RC2: o encaixe `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js`.
Nada da RC2 foi copiado para este ramo. O arquivo é servido direto do commit do D1 (`D8_ENCAIXE_ARQ`), e nenhum arquivo do D1, D4 ou D7 foi alterado.

## O que a RC2 mudou na parte do D8

- Arquivo da RC2: sha256 `c56c10cb09a701e19b01960c1646f4c3a536e29c76a37eca7d8e3d0f1e129c7b`.
- Base do D8 (c4fa4e3, C-7 com anexos): sha256 `2f7e74411880833e2df56be76f18a3b3a7c6b2292b8cf0547281be928ca84a38`.
- Diferença: só a função nova `novaConversa(projeto, pessoa)` (linhas 215–220), que faz duas coisas:
  - **C-11**: esquece as mensagens já entregues daquela pessoa e projeto nesta página. Sem isso, o mesmo texto com o mesmo anexo numa conversa nova era tratado como toque repetido.
  - **Item 5**: grava a hora em `sol_joana:joana_nova:<pessoa>:<projeto>`, que o adaptador da RC2 lê para não reabrir a conversa encerrada.

## Resultados (laboratório D1 × D4 × D7, `bin/rodar-integrado.sh`)

| Teste | v4 | v5.4 |
|---|---|---|
| Integração (12 cenários) com o encaixe da RC2 | 12/12 | 12/12 |
| C-7 anexos (8 cenários) com o encaixe da RC2 | 8/8 | 8/8 |
| **Novo** `teste/rc2-encaixe.test.mjs` (R2-00..R2-04) | 5/5 | 5/5 |
| Mesmo teste com o encaixe anterior do D8 (contraprova) | 0/5 | — |

O que o teste novo confere:
- **R2-01**: sem o "+ Nova", o toque repetido continua a ser uma mensagem só. Com o "+ Nova", a mensagem sai de novo, com o anexo, e a chave do item 5 é gravada.
- **R2-02**: o "+ Nova" de outro projeto não libera a repetição deste.
- **R2-03**: o "+ Nova" não apaga os envios guardados sem rede (C-7). Eles chegam uma vez só quando a rede volta.
- **R2-04**: o aparelho guarda só lembretes, sem bytes de imagem e sem token.

Saídas em `../../saidas/sol20-botao-01/decisao-d4/rc2/`. Como rodar: `D8_ENCAIXE_ARQ=<arquivo da RC2> D8_ENCAIXE=novo D8_TESTE=rc2-encaixe D4_PAGINA=v4|v54 bash estudio-integrado/canal-d4/integracao-d1d4d7/bin/rodar-integrado.sh <saída>`.

## Parecer: ACEITE COM RESSALVAS

**Aceito** o encaixe da RC2 como parte do D8: ele não quebra nada do que já passava e corrige o C-11.

| # | Ressalva | De quem |
|---|---|---|
| R-1 | `novaConversa` **sem** a pessoa limpa as mensagens entregues de **todas** as pessoas daquele projeto e não grava a chave do item 5. O index da RC2 sempre passa `sessao.user.id`, então hoje não acontece. Proposta: tornar a pessoa obrigatória (sem ela, não fazer nada). | D1 (dono da RC2); o D8 aceita a mudança |
| R-2 | A pessoa passada ao `novaConversa` tem de ser o **mesmo id** usado no `enviar`. Se não for, nada é liberado. O index da RC2 usa `sessao.user.id` nos dois. A tela do D7 tem de manter isso. | D7 |
| R-3 | No **mesmo** protocolo, o D4 guarda a imagem uma vez só (`_gravar_anexos`: `on conflict (protocolo, sha256) do nothing`). Assim, a 2ª mensagem com a mesma imagem fica sem anexo ligado a ela, embora o encaixe tenha enviado o anexo. No laboratório, as duas mensagens caíram no mesmo protocolo. A imagem está no protocolo, mas não na 2ª mensagem. | D4 |
| R-4 | O "+ Nova" completo (index + adaptador da RC2, que abre protocolo novo) **não** foi validado de ponta a ponta aqui. A página do laboratório é a do D7 `ee266bf`, e a rota é a v4/v5.4. Imitando o index da RC2 (`D8_NOVA_INDEX=1`), com o adaptador do laboratório e com o da RC2 (`D8_PAGINA_D4_RAIZ`), a 2ª mensagem com o mesmo texto **não chegou** ao servidor em 20 s. A causa não foi isolada: pode ser a mistura de versões ou a rota sem `nova_conversa`. Precisa do teste do D1 com a página da RC2 inteira. | D1 / D4 |

Observação para o D7, sem mudança pedida: com a autorização registrada, a tela mostra "Publicação: **Liberada**" e o botão "Publicar: bloqueado". Ninguém publicou nada (ver `decisao-d4/DECISAO-SEGURA-D8.md`), mas "Liberada" pode ser lido como "publicada".
