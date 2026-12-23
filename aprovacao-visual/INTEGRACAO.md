# Integração do D6 no Solutions Estúdio · guia único para D7 e D8

**Demanda nº 20 · etapas 1 a 4 e complemento APROVADOS pelo Renato (20/12/2026) para integração e testes.**
**Código definitivo: commit `1922bd5`** (ramo `claude/d6-aprovacao-visual`).
**Delta posterior: privacidade do ditado** (apontamento do D4 `49e7e84`), seção 10: 1 módulo novo + 1 patch aplicado **depois** dos dois
anteriores. Não muda nada da integração das etapas 1–4.
**Etapa 5 (comparação visual): APROVADA pelo Renato (20/12/2026).** Pacote definitivo no ramo `claude/d6-comparacao-visual`
(contém tudo das etapas 1–4 e do ditado, sem mudança). Seção 11: +1 linha, aplicada **depois** das três anteriores.
**Etapa 6 (integridade de imagens, áudios e anexos; G-3/G-10 do parecer D5 `1dacd07`):** ramo `claude/d6-integridade-anexos`
(a partir de `ee38cdb`, que fica preservado). Seção 12: **um patch contra a SOL publicada (v12)** — a SOL já traz o D6 das etapas 3–4
com ajustes do D7, então este delta vai como patch e não como cópia da pasta. Contrato: `anexos/CONTRATO-ANEXOS-D6.md`.

Este documento **substitui** as instruções anteriores (`ENTREGA-D7.md` da etapa 3, a seção “Etapa 4 — ainda não integrar” e as
seções de integração dos LEIA-ME). Em caso de dúvida, vale este arquivo.

Regras que continuam: o D6 **não toca** no `index.html` nem em arquivos do D7/D8; quem integra o arquivo principal é o **D7**;
sem publicação, implantação ou merge feitos pelo D6; Sistema MR e sistemas de clientes não são alterados; publicação continua
separada da aprovação visual (`publicacao_autorizada: false` em tudo).

---

## 1. O que entra

Tudo fica em `aprovacao-visual/`. No arquivo principal entram **2 linhas**, nada mais.

| Peça | Arquivo | Etapa |
|---|---|---|
| Ferramenta de marcação e aprovação visual | `prototipo/index.html`, `prototipo/aprovacao-core.js`, `prototipo/dados-ficticios.js` | 1–3 |
| Ponte da marcação no Estúdio (aba “Marcar alterações”) | `integracao/d6-no-estudio.js` | 2–3 |
| Navegar e capturar (tela, região, print, pedido) | `captura/index.html`, `captura/captura-core.js`, `captura/captura-tela.js` | 4 |
| Ponte da captura no Estúdio (aba “Navegar e capturar”) | `captura/captura-no-estudio.js` | 4 |
| Receber print pelo “Compartilhar” do Android | `captura/manifest.webmanifest`, `captura/sw-compartilhar.js`, `captura/icones/` | complemento |
| Sistema fictício só para demonstração e testes | `captura/sistema-exemplo/` | 4 |
| Adaptador para o fluxo do D8 (desligado) | `integracao/adaptador-d8.js` | 2 |
| Linhas do arquivo principal | `integracao/sol-v11-d6.patch`, `integracao/sol-v11-captura.patch` | 3, 4 |
| Ensaio da integração | `integracao/ensaiar-sol-v11.sh` | 3–4 + ditado |
| Ditado com privacidade (microfone da conversa) | `ditado/ditado-privado.js`, `integracao/sol-v11-ditado.patch` | delta D4 |
| Comparar versões (tela cheia, Alt+C) | `comparacao/index.html`, `comparacao/comparacao-core.js`, `comparacao/comparacao-no-estudio.js`, `integracao/sol-v11-comparacao.patch` | 5 |

## 2. Passo a passo para o D7 (arquivo principal)

Base conferida: `main` @`418354e` (SOL v11, painéis do D7).

1. No ramo de integração do D7, traga **só a pasta** do D6:
   ```
   git fetch origin claude/d6-aprovacao-visual
   git checkout origin/claude/d6-aprovacao-visual -- aprovacao-visual
   ```
2. Aplique as duas linhas, **nesta ordem**:
   ```
   git apply aprovacao-visual/integracao/sol-v11-d6.patch
   git apply aprovacao-visual/integracao/sol-v11-captura.patch
   ```
   Elas entram logo depois de `<script src="paineis/estudio-paineis.js"></script>`:
   ```html
   <script src="aprovacao-visual/integracao/d6-no-estudio.js" data-d6="aprovacao-visual/prototipo/index.html"></script>
   <script src="aprovacao-visual/captura/captura-no-estudio.js" data-captura="aprovacao-visual/captura/index.html"></script>
   ```
   A ordem importa: a captura entrega a tela para a aba “Marcar alterações” (`window.D6NoEstudio`).
3. Rode o ensaio no seu ramo: `bash aprovacao-visual/integracao/ensaiar-sol-v11.sh <seu-ramo>` (precisa de Node 22, python3 e Chrome;
   a suíte da conta usa playwright e `supabase-js` 2.120.0, ou `SDK_JS=<caminho>`). Esperado: `ENSAIO OK` e `index.html` com **+2/0**.
4. Decisões que são do D7 (o D6 não altera arquivos do D7):
   - `MIN.dev` em `paineis/estudio-paineis.js`: o D6 funciona sem cortar texto a partir de 300 px; recomendado **390**.
   - Identificação da versão (`rf-versao`, `SISTEMA`) conforme a ordem de publicação que o Renato escolher.
   - **Compartilhar → Solutions (Android):** para funcionar no Estúdio instalado, o `share_target` de `captura/manifest.webmanifest`
     e o tratamento de `captura/sw-compartilhar.js` precisam ir para o manifest e o service worker **do Estúdio**, no escopo da raiz
     (o Estúdio hoje não tem manifest). Até lá, colar e galeria funcionam no tablet.
5. Teste manual rápido na v11 integrada (modo demonstração): aba “Marcar alterações” (1ª) e “Navegar e capturar” (2ª) no painel de
   prévia; link “Abrir o sistema publicado” abre dentro, com selo “isolado”; “Capturar” → aba “Marcar alterações” com revisão `CAP-…`;
   “Enviar pedido” → mensagem na conversa.

**Reversão** (sem apagar nada): `git apply -R` dos dois patches, na ordem inversa. A pasta pode ficar: sem as linhas, nada a carrega.

## 3. Comportamento que deve continuar (todos cobertos por teste)

- **Etapa 1:** importar prints (botão, arrastar, colar); caneta com pressão; seta, círculo, retângulo, texto; cores e espessura;
  borracha; desfazer/refazer; zoom e mover (roda, pinça, mão); lado a lado, alternar, tela cheia; aprovar, solicitar ajustes,
  rejeitar, enviar imagem marcada, voltar à versão anterior; original com SHA-256; marcações em camada; registro encadeado; papéis.
- **Etapa 2:** “Marcar alterações” mostra/oculta ferramentas; marcar a tela atual e a proposta; imagem marcada com texto/áudio na
  conversa; rascunhos automáticos; painéis móveis do D7; textos sem corte; publicação separada.
- **Etapa 3:** `postMessage` com origem fixa (só a origem do Estúdio; `*` apenas em `file://`).
- **Etapa 4:** navegar dentro do Estúdio; sistema que não é tela do Estúdio abre **isolado** (`sandbox` sem `allow-same-origin`);
  navegar × desenhar sem alterar o sistema; capturar tela ou região; enviar direto para a marcação (SHA-256 conferido pelo D6);
  pedido com imagem, texto e áudio; barra móvel e ocultável; projeto/versão só com fonte confiável (divergente exige confirmação);
  print como reserva.
- **Complemento:** print colado/compartilhado abre direto no recorte (“Recortar e marcar” / “Marcar a imagem inteira”); botões
  Colar, Áudio e Pedido na barra; perfil computador / 2 em 1 / tablet; alvos maiores com dedo/caneta; palma por 2 s; atalhos
  N, D, C, R, P, A, H, Ctrl+Z, Ctrl+V, Esc.

## 4. Protocolos (`postMessage`, sempre com origem fixa)

**Marcação (D6)** — do D6 para o Estúdio `{origem:"sol-d6", formato, tipo, dados}`:
`pronto`, `mudou`, `decisao` (sempre `publicacao_autorizada:false`), `envio`, `modo`, `redimensionou`, `mensagem`
(`{revisao, mensagem, autor, texto, imagem, hash_marcada, versao, rotulo, audio, duracao}`), `ferramentas`, `painel`, `pacote`,
`importada` (`{revisao, versao, hash, marcacoes}`), `recusada` (`{motivo, codigo}`).
Do Estúdio para o D6 `{destino:"sol-d6", tipo, …}`: `abrir {revisao}`, `modo {modo}`, `pessoa {pessoa}`, `ferramentas {ligado}`,
`pacote`, `importar {dados:{imagem, hash, marcacoes[], projeto, versao, url, metodo, regiao, hash_original}}`.

**Captura** — da captura para o Estúdio `{origem:"sol-d6-captura", formato:"sol.captura/1", tipo, dados}`:
`pronto`, `navegou {url, leitura, isolado}`, `modo`, `capturou {metodo, hash, largura, altura}`, `captura` (mesmos dados de `importar`),
`pedido` (seção 5), `barra {oculta}`, `folha_print {perfil}`.
Do Estúdio para a captura `{destino:"sol-d6-captura", tipo, …}`: `contexto {dados:{projeto, versao, fonte, cadastro[], url}}`,
`pessoa {pessoa}`, `abrir {url}`, `marcada {dados}`. A ponte preenche o contexto com o projeto aberto (`E.projeto`: código,
versão publicada e “Endereço publicado”).

## 5. Formatos de dados

**`sol.aprovacao-visual/1`** (`revisao.pacoteIntegracao()`): `formato`, `revisao`, `titulo`, `projeto`, `estado`, `versao_atual`,
`proposta`, `versoes[]` (com `hash` SHA-256; imagem como `ref:<id>` ou data URL com `{comImagens:true}`), `marcacoes{}`,
`comentarios[]`, `decisoes[]`, `mensagens[]`, `envios[]`, `registro[]` encadeado, `cadeia {ok}`, `publicacao_autorizada:false`.

**`sol.captura/1`** (pedido, `CapturaCore.montarPedido`): `formato`, `autor`, `criado_em`, `texto`, `projeto`, `versao`,
`fonte_projeto` (“página”, “Estúdio…”, “endereço cadastrado” ou “confirmado pela pessoa”), `url`,
`anexos[] {tipo: captura|regiao|marcada|print|imagem|audio, nome, hash, dados, duracao, largura, altura, origem}`
(o recorte leva `origem.hash_original` e `origem.regiao`), `publicacao_autorizada:false`. Limites: 10 anexos, 25 MB cada, áudio até 5 min.

## 6. D8 · fluxo de desenvolvimento

Adaptador `integracao/adaptador-d8.js`, **desligado** (`D8_LIGADO = false`), testado contra o núcleo real do D8
(`claude/d8-estudio-integral`, `estudio-integral/prototipo/fluxo-core.js`): `teste/integracao.test.cjs`.

| Evento | Ação sugerida no D8 |
|---|---|
| `decisao: solicitar_ajustes` | `pedirCorrecao(u, id, nota)` com o link da imagem marcada |
| `decisao: rejeitar` | `pedirCorrecao(u, id, "rejeitada: " + nota)` (cancelar continua com quem tem esse papel) |
| `decisao: aprovar` | evidência do teste humano (`registrarTeste`); **nunca** `aprovar` nem `publicar` |
| `envio` / `mensagem` com imagem | anexar PNG marcado + `hash_marcada` ao trabalho |
| `pedido` (`sol.captura/1`) | sugerido: abrir/atualizar o trabalho do `projeto`+`versao` com `pedirCorrecao` e os anexos; **não implementado no adaptador** (sem novos desenvolvimentos nesta etapa) |
| nova entrega com print | `importarVersao(papel:"proposta")` → revisão volta a `em_revisao` |

Pendências do lado do D8: campo para anexos visuais e áudio no trabalho; papel equivalente a `revisor`; armazenamento das imagens.

## 7. Testes

```
node --test aprovacao-visual/teste/aprovacao.test.cjs     # núcleo da marcação
node --test aprovacao-visual/teste/integracao.test.cjs    # D6 → D8 (núcleo real do D8)
node --test aprovacao-visual/teste/captura.test.cjs       # núcleo da captura
bash aprovacao-visual/teste/mutacoes.sh                   # mutações (marcação, adaptador e captura)
node aprovacao-visual/teste/tela-e2e.mjs                  # tela da marcação (Chrome)
node aprovacao-visual/teste/captura-e2e.mjs               # tela da captura (Chrome, http local)
node --test aprovacao-visual/teste/ditado.test.cjs        # núcleo do ditado (delta D4)
node aprovacao-visual/teste/ditado-e2e.mjs                # ditado na página de demonstração (Chrome)
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh       # integração das 2 linhas + delta do ditado numa cópia do main
```
Resultados no commit aprovado: 24/24 · 8/8 · 19/19 · 38/38 · 27/27 · 22/22 · ENSAIO OK. Com o delta do ditado: núcleo 12/12,
mutações 46/46 (M39–M46 no ditado), ditado 12/12 e 14/14 na SOL v11, ensaio OK com os 3 patches. Saídas em `saidas/`.

## 8. Testes reais com o Renato (mantidos abertos)

- **P-01** — S Pen num Galaxy Tab real (12 passos).
- **P-02** — captura no aparelho real: Chrome/Edge no Dell 2 em 1, Compartilhar e Colar no Galaxy Tab, Sistema MR aberto isolado.
- **P-03** — ditado no aparelho real: o que cada navegador informa (local/baixar/externo) no Dell e no Galaxy Tab.
- **P-04** — comparação no aparelho real: S Pen, dedo, Dell (mouse, touchpad, caneta, Alt+C) e prints reais.
Roteiros em `PENDENCIAS.md`. Não bloqueiam a integração.

## 9. Para virar produto (depende de autorização)

Guardar imagens, áudios, pacotes e pedidos no Supabase (hoje: navegador; **nada foi criado no banco**); pessoa autenticada no
lugar das fictícias; cadeia com SHA-256 no lugar do FNV-1a; ligar o adaptador do D8. Publicação continua bloqueada.

## 10. Delta: privacidade do ditado (apontamento do D4 `49e7e84`, seção 4)

**Problema apontado.** O microfone da conversa (`#tMic`, função `ligarVoz()` do `index.html`) usava o reconhecimento de voz do
navegador sem pedir processamento local. No Chrome e no Edge, isso envia a voz ao serviço do fabricante (Google / Microsoft).
O comentário “sem custo, sem servidor” estava impreciso. **A gravação de áudio** (abas “Marcar alterações” e “Navegar e capturar”)
é outra função, grava no próprio navegador e **não muda**.

**O que passa a acontecer** (`ditado/ditado-privado.js`, sem rede própria, sem servidor, sem banco):

| Situação | Comportamento |
|---|---|
| Aparelho novo | ditado **desligado**; o 1º toque explica e pergunta “Ligar o ditado?” (nada é consultado antes) |
| Navegador reconhece no aparelho (`SpeechRecognition.available(...) = "available"`) | dita com `processLocally = true`, **sem** janela; botão com `data-processamento="local"` |
| Pacote de voz pt-BR pode ser baixado (`"downloadable"`) | pergunta antes; “Baixar e ditar no aparelho” chama `SpeechRecognition.install` e dita local |
| Só serviço externo (`"unavailable"`) ou navegador que não informa | **avisa antes**, nomeando o serviço provável, e só dita com consentimento: “Não usar” / “Só desta vez” / “Sempre neste aparelho” |
| Local falha ao começar (`service-not-allowed`, `language-not-supported`) | não cai para o externo sozinho: pede consentimento |
| Navegador sem ditado | botão desligado, com o motivo e a indicação de gravar áudio |

- Preferência só no aparelho (`localStorage["sol-ditado-v1"]`). “Só desta vez” **nunca** é gravado. Preferência ilegível volta a
  desligado. Mudou o texto do aviso → `VERSAO_AVISO` sobe e o consentimento é pedido de novo.
- Opções: botão direito, ou tocar e segurar (tablet / tela touch do Dell): retirar a autorização externa, ligar ou desligar.
- O ditado só escreve na caixa de texto da conversa; nunca preenche transcrição de áudio gravado.

**Passo a passo do D7** (depois dos passos da seção 2, sem refazê-los):
```
git checkout origin/claude/d6-aprovacao-visual -- aprovacao-visual
git apply aprovacao-visual/integracao/sol-v11-ditado.patch
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh <seu-ramo>
```
O patch faz duas coisas no `index.html`: (1) +1 linha `<script src="aprovacao-visual/ditado/ditado-privado.js"></script>`, logo depois
da linha da captura; (2) `ligarVoz()` passa de 13 para 4 linhas e delega ao módulo, com o mesmo nome e a mesma chamada. Se o módulo
não carregar, o microfone fica **desligado** (nunca volta ao ditado antigo). Esperado no ensaio: `index.html` com **+6/−13** no total.

**Reversão:** `git apply -R aprovacao-visual/integracao/sol-v11-ditado.patch` (só o ditado volta ao código anterior; as etapas 1–4 ficam).

**Limitações que continuam:** o reconhecimento local depende do navegador e da versão (Chrome/Edge recentes no Windows; no Android,
conforme o Chrome e a Samsung); onde o navegador não informa, o Estúdio trata como externo e pede consentimento. O D6 não consegue
garantir o que o serviço do fabricante faz com o áudio: o aviso diz isso e recomenda não ditar dados sensíveis. Roteiro real: P-03.

## 11. Etapa 5 · Comparar versões (APROVADA) — pacote definitivo

Reaproveita **integralmente** a tela aprovada (`comparacao/index.html` e `comparacao/comparacao-core.js`). O que o pacote acrescenta:

| Pedido | Como ficou |
|---|---|
| 1. Tela cheia | abre numa **camada própria** que cobre o Estúdio inteiro (`#cmp-camada`, `position:fixed`); o botão “Tela cheia” (ou T) usa a tela toda do aparelho (Fullscreen API) |
| 2. Atalho próprio | **Alt+C** abre e fecha; **Esc** fecha; o foco volta para onde estava. Outra combinação: `data-atalho="Ctrl+Shift+K"`, por exemplo |
| 3. SOL v13 | a ponte não depende de nada interno do D7: lê só o que existir (`E`, `demo`, `sessao`, `SolConta`, `#abas`, `aviso`). Sem a barra de abas, o D7 chama `ComparacaoNoEstudio.abrir()` de onde quiser ou liga `data-botao="flutuante"`. Testado também num Estúdio simulado sem painéis (`rf-versao` 13) |
| 4. Independência dos painéis | a camada fica fora de `#devp`/`#devc`; não muda a aba ativa nem o tamanho, o estado aberto/fechado ou maximizado dos painéis do D7 |
| 5. Tablet e computador | a tela aprovada (dedo, pinça, S Pen com palma ignorada, mouse, atalhos); aba tocável no tablet; 1280×800 sem rolagem lateral |
| 6. Sem dados fictícios no modo real | com login, o quadro abre em `?modo=real`: **não carrega** `dados-ficticios.js` nem `telas-ficticias.js`, começa vazio, quem decide é a pessoa logada e as telas oferecidas são só as reais (capturas e revisões não fictícias da marcação). O modo demonstração do Estúdio continua com as telas fictícias. Os dados dos dois modos ficam separados (`sol-comparacao-v1:real:*` × `:demo:*`) |
| 7. Aprovação presa à versão | cada decisão exige o **SHA-256 da atual e da proposta** que a pessoa está vendo; se não forem os da rodada vigente, é recusada (409). A decisão e o registro guardam os dois hashes, o projeto e a versão abertos; o relatório mostra os hashes |

**Passo a passo do D7** (depois das seções 2 e 10, sem refazê-las):
```
git fetch origin claude/d6-comparacao-visual
git checkout origin/claude/d6-comparacao-visual -- aprovacao-visual
git apply aprovacao-visual/integracao/sol-v11-comparacao.patch
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh <seu-ramo>
```
A linha entra logo depois da linha do ditado:
```html
<script src="aprovacao-visual/comparacao/comparacao-no-estudio.js" data-comparacao="aprovacao-visual/comparacao/index.html"></script>
```
Esperado no ensaio: `index.html` com **+7/−13** no total e `ENSAIO OK`. Decisões que são do D7: lugar do botão na SOL v13
(aba, menu ou `data-botao="flutuante"`), o atalho, se Alt+C conflitar com algo novo, e o papel de quem está logado (`data-papel`, padrão `revisor`).

**Eventos para o D7/D8** (no `document` do Estúdio): `comparacao:pronto`, `comparacao:decisao` (com `versao.atual`, `versao.proposta`,
`rodada`, `publicacao_autorizada: false`), `comparacao:comentario`, `comparacao:rodada`, `comparacao:relatorio`, `comparacao:fechar`.
API: `ComparacaoNoEstudio.abrir()`, `.fechar()`, `.alternar()`, `.comparar({ titulo, projeto, versao, atual: { rotulo, imagem }, proposta: { rotulo, imagem } })`.

**Reversão:** `git apply -R aprovacao-visual/integracao/sol-v11-comparacao.patch`. Só a comparação sai; marcação, captura e ditado ficam.
Para apagar o que ficou no navegador: IndexedDB `sol-comparacao` e as chaves `sol-comparacao-v1:*` do `localStorage`. Nada foi criado no banco.

**Observação:** a ferramenta de marcação (etapas 1–3) continua carregando as próprias revisões de exemplo; a comparação, no modo
real, ignora essas revisões e só oferece telas reais.

## 12. Etapa 6 · Integridade de imagens, áudios e anexos (G-3 e G-10 do parecer D5 `1dacd07`)

Contrato completo, formatos conferidos e exemplos: **`anexos/CONTRATO-ANEXOS-D6.md`**. Resumo para o D7/D8:

- **SHA-256 sobre os bytes** do arquivo em toda a marcação e captura (o mesmo do D4 e do D8). Registros anteriores (hash sobre o texto
  do data URL) continuam valendo: `IntegridadeAnexosD6.conferirHash(hash, dados)` → `bytes` ou `legado_texto`.
- **Evento novo `anexos`** (depois da `mensagem` e do `pedido`, que não mudam) → no Estúdio chega como `d6:anexos` / `captura:anexos`
  pelas pontes já integradas. Formato `sol.anexos-d6/1`: original, recorte, marcada, áudio, texto inteiro, projeto e versão; o que não
  puder seguir fica em `preservados` com o conteúdo intacto e aviso claro (nada some em silêncio).
- **Para o D4 (sem alterar):** `paraPedidoD4(pacote)` → `canal.enviar({d6:{pedido}})` / `dePedidoCapturaD6` (todos os papéis);
  `paraMensagemD4(pacote)` → `deMensagemD6` (marcada + áudio; o resto em `fora`); `dividir()` para mais de 10; `entregarD4()` confere os bytes.
- **Para o D8 (sem alterar):** `entregarD8(ClienteEstudio.Anexos, pacote)` grava e confere SHA-256 e tamanho.
- **Pacote do canal com imagens:** `{destino:"sol-d6", tipo:"pacote", comImagens:true}`.

| Passo do D7 | Comando |
|---|---|
| Aplicar (SOL v12 `aba1ad3` ou v13 `1781d41`) | `git apply aprovacao-visual/integracao/sol-v12-anexos.patch` (do ramo `claude/d6-integridade-anexos`) |
| Conferir | `index.html` +1/−0; mudam só `anexos/integridade-anexos.js` (novo), `prototipo/index.html`, `captura/index.html`, `captura/captura-tela.js` |
| Ensaiar | `bash aprovacao-visual/integracao/ensaiar-sol-v12-anexos.sh origin/main` → `ENSAIO OK` (saídas em `saidas/saida-ensaio-sol-v12-anexos.txt` e `…-v13-…`) |
| Reverter | `git apply -R aprovacao-visual/integracao/sol-v12-anexos.patch` (o ensaio confere que volta byte a byte) |

Na v13 do D7, o teste `M-08` termina conferindo que nenhum arquivo do D6 difere do main: com o patch aplicado ele acusa o próprio patch
(as medidas de tela do M-08 passam). Esperado até o D7 integrar; o ensaio mostra isso explicitamente.
Não muda: a comparação aprovada (etapa 5), as pontes, os painéis, o D4, o D8. Pendência no aparelho real: P-05 (`PENDENCIAS.md`).


## 15. Etapa 8 · Marcações e voz viram demandas (PROPOSTA — sem patch)

Ramo `claude/d6-etapa8-demandas` (a partir de `fc5bddd`, que não muda). Somente protótipo e simulação: **não há patch para a SOL**
nesta etapa e nada deve ser integrado antes da aprovação. Documentos: `demandas/PROPOSTA-ETAPA8.md` e o guia
`demandas/INTEGRACAO-D4-D7.md` (ordem, rotas e regras do D4, linha proposta para o D7, critérios de aceite).

Proposta para quando for aprovada:

| Quem | O quê |
|---|---|
| D7 | uma linha no `index.html` carregando a ponte da etapa 8 (a ser entregue pelo D6 como patch, como nas etapas 3–7), com a mesma `data-revisores` |
| D4 | rota `POST/GET /estudio/v1/aprovacoes`, tabelas do C-2 (`demandas/c2/c2-aprovacoes-proposta.sql`), guarda do Maestro e os 2 pontos de compatibilidade do canal |
| D4 | IAP real para a transcrição (só com o consentimento registrado) |
| D8 | nenhum componente alterado |

**Reversão:** nada a reverter na SOL. O protótipo grava só na memória da página.

## 16. Etapa 8 · ponte na SOL v15 com o D4 real (4040970)

Ramo `claude/d6-etapa8-v15` (SOL v15 `2e85f20` + etapa 8). Substitui o `sol-v14-demandas.patch` do ramo `claude/d6-etapa8-demandas`.

| Passo do D7 | Comando |
|---|---|
| Aplicar | `git apply aprovacao-visual/integracao/sol-v15-demandas.patch` (index.html: 1 linha, depois da ponte Compartilhar) |
| Ensaiar | `bash aprovacao-visual/integracao/ensaiar-sol-v15-demandas.sh` → `ENSAIO OK` (inclui o laboratório com o D4 real) |
| Ligar o D4 real | na linha da ponte, `data-conexao="real"` (rota padrão `FUNC + "/estudio-joana"`, cliente `joana-estudio-d4/nucleo/cliente-estudio.mjs`; `data-api`, `data-rota` e `data-cliente-d4` mudam isso) |
| Reverter | tirar `data-conexao="real"` (volta à simulação) ou `git apply -R aprovacao-visual/integracao/sol-v15-demandas.patch` |

Compatibilidade com o D4 v5 resolvida no D6 (nada do D4 alterado): uma conversa por demanda (`demanda` + `revisao`; a revisão vai como
`<revisão>@<12 do SHA-256 da tela marcada>-<sufixo do fluxo>`); `hash` dos anexos = SHA-256 dos bytes (INT-1); C-2 pelo próprio cliente do
D4 (`registrarAprovacao`, `historicoAprovacoes`, `chaveAprovacoes` → `{kid, chave}`); recibo conferido também por `por` = id do login;
projeto do D4 = `E.projeto.id`; `apikey` + Bearer como o encaixe do D8; a correção pedida não é repetida no canal (o C-2 já a põe no pedido).
A Joana responde em texto: vira solicitação quando traz `Título:`, `Critérios de aceite:` com itens numerados e, se quiser,
`Descrição:` e `Prioridade: … · destino sugerido: D…`; qualquer outra resposta é conversa. A linha ENTREGA do D4 não traz a tela:
vale a tela trazida no passo 7 (📷 Tela entregue) ou a versão mais nova que entrou na mesma revisão da marcação.

## 17. Demandas exigem leitura registrada (23/12)

A tela de demandas passou a carregar `precisao/leitura-core.js` e só cria ou envia quando `estado.leituras[versão]` está `lida` e a assinatura bate com as marcações atuais (`leituraPendente` em `prototipo/aprovacao-core.js`). Revisões antigas, sem esse registro, abrem normalmente e oferecem “Ler as marcações agora”. Nenhum arquivo do D1, D7 ou D8 mudou. `integracao/sol-v15-demandas.patch` é anterior a esta regra: gerar de novo com `gerar-patch-demandas.sh` quando a integração for autorizada.
