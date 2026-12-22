# Laboratório da assinatura que roda inteiro no navegador

Ordem de 22/12/2026, 18:38Z: o Codespace "potential guide" devolve HTTP 401 na porta 8080 privada
mesmo com os cookies de terceiros permitidos no Chrome do Galaxy. Pedido: outra solução, e avaliar
acesso privado pelo navegador **sem Codespace**, sem nova infraestrutura, publicação ou despesa sem autorização.

## Diagnóstico revisto

- O 401 vem do **portão de portas do GitHub** (autenticação do encaminhamento da porta privada), antes de
  chegar ao laboratório. O servidor do laboratório não chega a ser consultado, então trocar configuração
  do laboratório não resolve.
- Esta sessão não tem acesso a Codespaces (a API do GitHub responde 403), portanto não consegue ver
  nem corrigir o encaminhamento. Repetir tentativas no Codespace só gasta máquina.
- Conclusão: tirar o servidor do caminho. Se a página não depende de servidor nenhum, não há porta, não há 401.

## A solução: tudo dentro da página

| Parte | No laboratório de servidor (`bin/laboratorio-galaxy.sh`) | Na página do navegador |
|---|---|---|
| Tela de assinatura | D7 @f1644d3, sem mudança | a mesma, sem mudança (`assinatura-maestro/…`) |
| Servidor da Central | `pts-hml` do D4 @f977c0e no Deno/Node | o **mesmo código** do D4 @f977c0e, empacotado (`d8/central-d4.js`) |
| Banco da Central | Postgres 16 descartável com o SQL do D4 | **réplica em JavaScript** das regras do SQL do D4 usadas na assinatura (`banco-js.mjs`), partindo do estado do retrato (`d8/estado.json`), conferida contra o SQL real (ver abaixo) |
| Passkey do Renato | chave fictícia do D4 (`assinar.mjs`) | a mesma chave fictícia, assinando com WebCrypto (P-256, DER) |
| GitHub | repositórios git temporários | os mesmos ramos e arquivos, em memória (`d8/github.json`) |
| "Publicar no laboratório" | junção simulada no main do laboratório | a mesma: main novo em memória + comprovação real do D4 (`POST maestro/publicacao`) |

O pedido do piloto (Maestro do D1, fluxo do D8, entrega, parecer, "aguardando o Renato") é produzido
pelo laboratório real e congelado em um **retrato**. A página parte desse retrato; aprovar, autorizar e
publicar acontecem de verdade no código do D4, dentro do navegador. "Começar de novo" recarrega a página
e volta ao retrato. Nada sai do aparelho.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `gerar-retrato.mjs` | Roda o piloto no laboratório real até "aguardando o Renato" e grava `banco.sql`, `github.json`, `config.json` |
| `ambiente-navegador.mjs` | `Deno` de mentira (env fictício, `serve` captura a rota), cliente Supabase que chama o banco da página, `fetch` para login, chave e GitHub fictícios |
| `central-navegador.mjs` | Liga a réplica do banco, GitHub em memória e a junção simulada |
| `banco-js.mjs` | Réplica de `public.pts_api`, `pts_decisao_d4`, `pts_custodia` e `pts_custodia_chave` (com `pts_hml.decidir`, `registrar_evento`, `mensagem_humana`, `d4_*`, `conferir_cadeia`, gatilhos `evento_coerente`, `d4_decisao_exige_conteudo`, `d4_decisao_conteudo`, prova da âncora e cadeia de hash dos eventos). Mesmas mensagens e formatos; cada chamada é uma transação. O que a assinatura não usa recusa com "operação fora da réplica" |
| `extrair-estado.mjs` | Carrega o `banco.sql` do retrato no PGlite (Node) e grava `estado.json` lido pelo próprio SQL do D4 (inclusive `d4_conteudo_central`) |
| `sombra-banco.mjs` | Conferência: a página roda no Chromium e cada chamada ao banco vai ao SQL real (PGlite no Node, cuja resposta a página usa) e à réplica; as respostas são comparadas |
| `ligacao-navegador.mjs` | Servida no lugar de `simulacao.mjs` da tela do D7: porta para as rotas do D4, assinatura WebCrypto, faixa "Laboratório D8" |
| `montar-pagina.mjs` | Monta a pasta da página: borda do D4 de um worktree de f977c0e (como o `base.sh`), duplos, esbuild e os arquivos usados da tela do D7 |

Gerar e montar:

```
PORTA=55698 bash estudio-integrado/sol20-botao-01/bin/central-d4.sh \
  node --no-warnings estudio-integrado/sol20-botao-01/navegador/gerar-retrato.mjs /tmp/navlab/retrato
node --no-warnings estudio-integrado/sol20-botao-01/navegador/montar-pagina.mjs /tmp/navlab/retrato /tmp/navpag
```

`montar-pagina.mjs` precisa de `esbuild` 0.24.2 e `@noble/hashes` 1.6.1 em `NAV_NODE_MODULES`
(padrão `/tmp/navbuild/node_modules`). O PGlite só é usado no Node, para extrair o estado e para a conferência.

### Por que a réplica (ordem de 22/12, 19:14Z: "Failed to fetch" no Galaxy)

A página privada do Claude bloqueia qualquer `fetch` para outros sites. O PGlite precisa baixar o seu
`.wasm` e dados da jsDelivr, então a primeira versão da página parava em "Não foi possível preparar o
laboratório: Failed to fetch". O Renato escolheu (19:24Z) trocar o Postgres da página por uma réplica em
JavaScript. O **código do servidor do D4 continua o real**; só o banco por trás dele é reescrito.

Conferência (`sombra-banco.mjs`), 22/12:

```
node navegador/sombra-banco.mjs /tmp/navlab/retrato http://127.0.0.1:8095/                → 95 chamadas, 0 diferenças, 0 erros
node navegador/sombra-banco.mjs /tmp/navlab/retrato http://127.0.0.1:8095/ pedir_ajuste   → 31 chamadas, 0 diferenças, 0 erros
```

As respostas são comparadas inteiras; só os horários são mascarados. Na apresentação a réplica recebe o
mesmo identificador e horário do Postgres, então o conteúdo assinado, o seu sha256, a cadeia de hash dos
eventos e a prova da âncora têm de sair idênticos, e saíram. A serialização do jsonb da réplica também é
conferida contra o `dados::text` do Postgres em todos os eventos do retrato.

## O que o retrato NÃO leva

- O endereço do HML vira `hml.laboratorio.invalid` (aparece só em textos de configuração do D4; nada é chamado).
- O e-mail de login vira `renato.couto@laboratorio.invalid` (o mesmo em `ambiente-navegador.mjs`).
- Os segredos do cofre do laboratório (aleatórios do `base.sh` do D4, sem uso na assinatura) viram
  `ficticio-sem-uso-no-navegador`.
- A chave da passkey é a chave **fictícia e pública** do laboratório do D4, nunca a do Renato.

## Teste feito aqui (Chromium, 1205×753 como o Galaxy Tab S9)

Página pronta em cerca de 1,3 s; aprovar → aprovado (assinatura conferida pelo D4); autorizar → autorizado;
"Publicar no laboratório" → a tela do D7 mostra "Publicação concluída … na versão b237d30"; a faixa mostra
os cinco horários; nenhum erro no console e **nenhuma chamada para fora**. Conferida também no
visualizador da página privada: a tela de assinatura abre sem erros.

## Limites

- A réplica cobre o roteiro da assinatura (aprovar, pedir ajuste, autorizar, conferir, publicar). Fora dele, recusa.
- É laboratório: dados fictícios, sem HML, sem merge, sem publicação real. A passkey real do Galaxy
  não é usada (a tela assina com a chave fictícia, como no laboratório de servidor).
- A página está na página privada do Claude (só a conta do Renato abre), autorizada por ele em 22/12 19:10Z.

## Resultado no Galaxy Tab S9 físico (Joana, 22/12/2026 19:40Z)

Referência: commit 7715561b0615c2e1af9615d2994cd21a0296fd80 (página privada, versão com a réplica do banco).
**Aprovado nos cenários testados.**

| Cenário | Horário (Galaxy) | Resultado |
|---|---|---|
| Aprovação | 16:35:40 | registrada |
| Autorização | 16:35:44 | registrada |
| Publicação simulada | 16:36:06 | concluída; histórico conferido |
| Solicitação de ajuste ("reduzir o botão para 44 pixels e manter a cor azul") | 16:39 | pedido registrado; etapas seguintes bloqueadas |

Ordem da Joana: preservar a entrega 7715561 e aguardar a conclusão do D4 e a reauditoria do D3 antes de
integrar as novas regras de retirada. Sem repetir os testes feitos, sem implantação e sem despesas.
