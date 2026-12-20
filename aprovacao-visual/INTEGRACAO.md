# Integração do D6 no Solutions Estúdio · guia único para D7 e D8

**Demanda nº 20 · etapas 1 a 4 e complemento APROVADOS pelo Renato (20/12/2026) para integração e testes.**
**Código definitivo: commit `1922bd5`** (ramo `claude/d6-aprovacao-visual`). Os commits seguintes deste ramo só mudam documentos e saídas de teste.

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
| Ensaio da integração | `integracao/ensaiar-sol-v11.sh` | 3–4 |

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
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh       # integração das 2 linhas numa cópia do main
```
Resultados no commit aprovado: 24/24 · 8/8 · 19/19 · 38/38 · 27/27 · 22/22 · ENSAIO OK. Saídas em `saidas/`.

## 8. Testes reais com o Renato (mantidos abertos)

- **P-01** — S Pen num Galaxy Tab real (12 passos).
- **P-02** — captura no aparelho real: Chrome/Edge no Dell 2 em 1, Compartilhar e Colar no Galaxy Tab, Sistema MR aberto isolado.
Roteiros em `PENDENCIAS.md`. Não bloqueiam a integração.

## 9. Para virar produto (depende de autorização)

Guardar imagens, áudios, pacotes e pedidos no Supabase (hoje: navegador; **nada foi criado no banco**); pessoa autenticada no
lugar das fictícias; cadeia com SHA-256 no lugar do FNV-1a; ligar o adaptador do D8. Publicação continua bloqueada.
