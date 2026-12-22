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
| Banco da Central | Postgres 16 descartável com o SQL do D4 | o mesmo SQL, retratado com `pg_dump`, carregado no **PGlite** (vai como `d8/banco.txt`: a página privada do Claude não serve `.sql`) (Postgres em WebAssembly, 0.6.3, da jsDelivr) |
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
| `ambiente-navegador.mjs` | `Deno` de mentira (env fictício, `serve` captura a rota), cliente Supabase que chama o PGlite, `fetch` para login, chave e GitHub fictícios |
| `central-navegador.mjs` | Liga o PGlite, carrega o retrato, fila única de chamadas, GitHub em memória e a junção simulada |
| `ligacao-navegador.mjs` | Servida no lugar de `simulacao.mjs` da tela do D7: porta para as rotas do D4, assinatura WebCrypto, faixa "Laboratório D8" |
| `montar-pagina.mjs` | Monta a pasta da página: borda do D4 de um worktree de f977c0e (como o `base.sh`), duplos, esbuild e os arquivos usados da tela do D7 |

Gerar e montar:

```
PORTA=55698 bash estudio-integrado/sol20-botao-01/bin/central-d4.sh \
  node --no-warnings estudio-integrado/sol20-botao-01/navegador/gerar-retrato.mjs /tmp/navlab/retrato
node --no-warnings estudio-integrado/sol20-botao-01/navegador/montar-pagina.mjs /tmp/navlab/retrato /tmp/navpag
```

`montar-pagina.mjs` precisa de `esbuild` 0.24.2 e `@noble/hashes` 1.6.1 em `NAV_NODE_MODULES`
(padrão `/tmp/navbuild/node_modules`). A página não leva binários: o PGlite vem da jsDelivr, versão fixa.

## O que o retrato NÃO leva

- O endereço do HML vira `hml.laboratorio.invalid` (aparece só em textos de configuração do D4; nada é chamado).
- O e-mail de login vira `renato.couto@laboratorio.invalid` (o mesmo em `ambiente-navegador.mjs`).
- Os segredos do cofre do laboratório (aleatórios do `base.sh` do D4, sem uso na assinatura) viram
  `ficticio-sem-uso-no-navegador`.
- A chave da passkey é a chave **fictícia e pública** do laboratório do D4, nunca a do Renato.

## Teste feito aqui (Chromium, 1205×753 como o Galaxy Tab S9)

Página pronta em cerca de 4 s; aprovar → aprovado (assinatura conferida pelo D4); autorizar → autorizado;
"Publicar no laboratório" → a tela do D7 mostra "Publicação concluída … na versão b237d30"; a faixa mostra
os cinco horários; nenhum erro no console e nenhuma chamada para fora além da jsDelivr.

## Limites

- Precisa de internet só para baixar o PGlite da jsDelivr na primeira abertura.
- É laboratório: dados fictícios, sem HML, sem merge, sem publicação real. A passkey real do Galaxy
  não é usada (a tela assina com a chave fictícia, como no laboratório de servidor).
- Para abrir no Galaxy a página precisa estar num endereço HTTPS privado. O caminho previsto é uma
  página privada do Claude (só a conta do Renato abre), que depende de autorização.
