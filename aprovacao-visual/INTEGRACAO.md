# Integração da aprovação visual (D6) com D7 e D8

Situação (etapa 3): **etapa 2 aprovada; entrega definitiva pronta para o D7 integrar na SOL v11** (instruções em `ENTREGA-D7.md`). Nada ligado pelo D6. Nenhum componente do D7 ou do D8 foi alterado. Este documento descreve o que o D6 oferece e o que precisa de cada lado para a integração definitiva, que só acontece depois da aprovação do Renato.

## 1. Pacote de dados `sol.aprovacao-visual/1`

Gerado por `revisao.pacoteIntegracao()` (núcleo `prototipo/aprovacao-core.js`). É uma cópia: mexer no pacote não altera a revisão.

| Campo | Conteúdo |
|---|---|
| `formato` | `"sol.aprovacao-visual/1"` |
| `revisao`, `titulo`, `projeto` | identificação da tela em revisão |
| `estado` | `em_revisao` · `aprovada` · `ajustes_solicitados` · `rejeitada` |
| `versao_atual`, `proposta` | ids das versões comparadas |
| `versoes[]` | `{id, rotulo, papel, hash (sha256:…), largura, altura, origem, autor, criado_em, imagem}` — `imagem` vai como `ref:<id>` (com `{comImagens:true}` vai o data URL) |
| `marcacoes{versao: []}` | `{id, tipo, cor, espessura, pontos[[x,y,(pressão)]], texto?, tamanho?, autor, criado_em, versao}` em pixels da imagem original |
| `comentarios[]` | `{id, autor, texto, versao, criado_em}` |
| `decisoes[]` | `{id, decisao, estado, versao, hash_versao, marcacoes[], nota, por, em, publicacao_autorizada:false}` |
| `mensagens[]` | conversa: `{id, autor, texto, envio, versao, audio:{hash, duracao, tipo, dados}, criado_em}` (áudio vai como `ref:` sem `comImagens`) |
| `envios[]` | imagem marcada: `{id, versao, hash_original, hash_marcada, destino, marcacoes[], por, em, entregue:false}` |
| `registro[]` | eventos encadeados `{n, em, por, tipo, dados, anterior, hash}` |
| `cadeia` | `{ok, eventos}` ou `{ok:false, quebra:n}` |
| `publicacao_autorizada` | **sempre `false`** |

Garantias testadas: imagem original congelada e com SHA-256; marcações em camada separada; toda ação com autor; recusas registradas; registro adulterado é recusado ao reabrir (código 422).

## 2. D7 · painéis móveis (iframe + `postMessage`)

O D6 abre dentro de qualquer painel com `prototipo/index.html?embutido=1` (sem topo e sem menu; se adapta ao tamanho do painel e reenquadra a imagem enquanto o usuário não tiver mexido no zoom).

Do D6 para o painel (`{origem:"sol-d6", formato, tipo, dados}`):

| tipo | dados |
|---|---|
| `pronto` | `{revisoes: [ids]}` |
| `mudou` | `{revisao, estado, eventos}` |
| `decisao` | `{revisao, decisao, versao, publicacao_autorizada:false}` |
| `envio` | `{revisao, envio, versao, hash_marcada}` |
| `modo` | `{modo}` |
| `redimensionou` | `{largura, altura}` |
| `mensagem` | `{revisao, mensagem, autor, texto, imagem, hash_marcada, versao, rotulo, audio, duracao}` |
| `ferramentas` | `{ligado}` |
| `painel` | `{visivel}` ou `{largura}` |
| `pacote` | pacote completo da seção 1 |

Do painel para o D6 (`{destino:"sol-d6", tipo, …}`): `abrir {revisao}`, `modo {modo: marcar|lado|alternar}`, `pessoa {pessoa}`, `ferramentas {ligado}`, `pacote`.

Demonstração sem tocar no D7: `prototipo/painel-d7-simulado.html` (painel arrastável e redimensionável; teste T19).

**Com os painéis reais do D7:** `previa-integrada/index.html`, gerada por `integracao/gerar-previa-integrada.mjs` a partir do `index.html` SOL v11 e de `paineis/estudio-paineis.{js,css}` do `main` (antes: ramo `claude/d7-paineis-estudio`) (lidos com `git show`, sem alterar nada). A ponte `integracao/d6-no-estudio.js`:
- põe a aba **“Marcar alterações”** (primeira aba) no painel `#devp`, que o D7 já torna redimensionável, ocultável e maximizável;
- abre o D6 num quadro próprio dentro do painel (o quadro não é recriado quando o D7 oculta/reabre painéis: teste T27);
- recebe `mensagem` do D6 e mostra a imagem marcada, o texto e o áudio na conversa do Estúdio (usa a função `bolha` do próprio Estúdio);
- recebe `decisao` e avisa que não publica.

Integração definitiva no `index.html`: 1 linha, em `integracao/sol-v11-d6.patch`. **Quem aplica é o D7** (arquivo principal), conforme a etapa 3.

**Pendências para o D7:** (a) ~~trocar `"*"` por origem fixa~~ **feito na etapa 3** (mesma origem do Estúdio; `*` só em `file://`; teste T30); (b) o D7 passar a pessoa autenticada em vez do seletor fictício; (c) tamanho mínimo do painel: o D6 não corta texto a partir de 300 px (T29); recomendado `MIN.dev = 390` no componente do D7.

## 3. D8 · fluxo de desenvolvimento

Adaptador pronto: `integracao/adaptador-d8.js` (`planoD8` gera as intenções; `executarNoD8` só executa com `ligado: true`; `D8_LIGADO = false`). Testado contra o **núcleo real do D8** (ramo `claude/d8-estudio-integral`, lido com `git show`): `teste/integracao.test.cjs`, 8/8.

| Evento D6 | Ação sugerida no D8 (`fluxo-core.js` do ramo `claude/d8-estudio-integral`) |
|---|---|
| `decisao: solicitar_ajustes` | `pedirCorrecao(u, id, nota)` com o link do envio da imagem marcada |
| `decisao: rejeitar` | `pedirCorrecao(u, id, "rejeitada: " + nota)` — cancelar continua com quem tem o papel `cancelar` |
| `decisao: aprovar` | anexar como evidência do teste humano (`registrarTeste`), **nunca** chamar `aprovar` nem `publicar` |
| `envio` | anexar PNG marcado + `hash_marcada` ao trabalho |
| nova entrega do agente com print | `importarVersao(papel:"proposta")` → revisão volta a `em_revisao` |

**Pendências para o D8:** campo para anexos visuais no trabalho; papel equivalente a `revisor`; armazenamento das imagens (hoje no navegador do protótipo).

## 4. Para virar produto (depende de autorização)

- Guardar imagens e pacotes no Supabase Storage/tabelas (hoje: `localStorage` do navegador). **Não foi criado nada no banco.**
- Autenticação real no lugar das pessoas fictícias.
- Cadeia com SHA-256 no lugar do FNV-1a do protótipo (o hash das imagens já é SHA-256).
- Publicação continua bloqueada: `PUBLICACAO_LIGADA = false`.
