# Entrega definitiva do D6 para o D7 integrar · Demanda nº 20, etapa 3

**Para:** D7 (responsável pela integração no arquivo principal). **De:** D6. **Data:** 20/12/2026.
**Situação:** etapa 2 aprovada pelo Renato (commit `7894a11`). Pronto para integrar na próxima versão. **O D6 não toca no `index.html`.** Sem publicação e sem merge feitos pelo D6.

## 1. Compatibilidade com a SOL v11 (confirmada)

Base conferida: `main` @`418354e` (SOL v11, painéis do D7). Ensaio automático numa cópia descartável do main:

```
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh
```

O ensaio confere: main = v11 · o ramo do D6 só mexe em `aprovacao-visual/` · fusão sem conflito (`git merge-tree`) · o patch muda só +1 linha · testes do D7 (painéis) e da conta passam na cópia integrada · núcleo do D6 · tela do D6 dentro da v11 servida por **http** (origem real). Saída real: `saidas/saida-ensaio-sol-v11.txt`.

## 2. Componentes (tudo em `aprovacao-visual/`)

| Arquivo | Papel |
|---|---|
| `prototipo/index.html` | a ferramenta (abre sozinha ou embutida com `?embutido=1`) |
| `prototipo/aprovacao-core.js` | regras (versões, marcações, conversa, decisões, registro encadeado) |
| `prototipo/dados-ficticios.js` | telas e pessoas fictícias (até haver dados reais autorizados) |
| `integracao/d6-no-estudio.js` | ponte: aba “Marcar alterações” no painel `#devp`, quadro do D6, mensagem na conversa |
| `integracao/adaptador-d8.js` | D6 → D8 (desligado: `D8_LIGADO = false`) |
| `integracao/sol-v11-d6.patch` | **a única mudança no arquivo principal** (+1 linha) |
| `integracao/ensaiar-sol-v11.sh` | ensaio da integração (repita depois de aplicar) |

## 3. Passo a passo para o D7

1. No ramo de integração do D7 (a partir do main v11), traga **só a pasta** `aprovacao-visual/` do ramo `claude/d6-aprovacao-visual` @ commit desta entrega:
   `git checkout <commit-D6> -- aprovacao-visual`
2. Aplique a linha no `index.html`:
   `git apply aprovacao-visual/integracao/sol-v11-d6.patch`
   (entra logo depois de `<script src="paineis/estudio-paineis.js"></script>`).
3. Recomendação do próprio D7 (CONFERENCIA.md §4): subir `MIN.dev` de 300 para **390** em `paineis/estudio-paineis.js`. É arquivo do D7, por isso **não alterei**. O D6 funciona e não corta texto a partir de 300 px (teste T29), mas fica mais confortável a partir de 390.
4. Identificação da versão (rf-versao, SISTEMA, PS-17/P-14) fica com o D7, conforme a ordem de publicação que o Renato escolher.
5. Rode: `bash aprovacao-visual/integracao/ensaiar-sol-v11.sh <seu-ramo>` e as suítes do D6 (seção 5).

**Reversão:** `git apply -R aprovacao-visual/integracao/sol-v11-d6.patch` (a pasta pode ficar; sem a linha, nada a carrega).

## 4. Funcionalidades aprovadas que devem continuar (todas cobertas por teste)

Etapa 1: importar prints (botão, arrastar, colar) · caneta com pressão · seta, círculo, retângulo, texto · cores e espessura · borracha · desfazer/refazer · zoom e mover (roda, pinça, mão) · lado a lado, alternar, tela cheia · aprovar, solicitar ajustes, rejeitar, enviar imagem marcada, voltar à versão anterior · original com SHA-256, marcações em camada, registro encadeado · papéis · tablet/S Pen/toque/mouse.
Etapa 2: “Marcar alterações” mostra/oculta ferramentas · marcar a tela atual e a proposta · imagem marcada com texto/áudio na conversa · rascunhos automáticos · painéis móveis (D7) + painel lateral ajustável · textos sem corte · publicação separada.
Etapa 3: `postMessage` com **origem fixa** (só a própria origem do Estúdio; `*` apenas no arquivo local `file://`) — teste T30.

## 5. Testes

```
node --test aprovacao-visual/teste/aprovacao.test.cjs     # núcleo
node --test aprovacao-visual/teste/integracao.test.cjs    # D6 → D8 com o núcleo real do D8
bash aprovacao-visual/teste/mutacoes.sh                   # mutações
node aprovacao-visual/teste/tela-e2e.mjs                  # tela (Chrome)
bash aprovacao-visual/integracao/ensaiar-sol-v11.sh       # integração na SOL v11
```

## 6. Pendências registradas (não bloqueiam a integração)

- **Teste da S Pen num Galaxy Tab real** — ver `PENDENCIAS.md` (roteiro pronto).
- Pessoa autenticada: hoje o D6 usa as pessoas fictícias (Ana/Bruno/Carla). Ligar ao login real depende de dados reais autorizados.
- Armazenamento: imagens, áudios e rascunhos ficam no navegador (`localStorage`). Guardar no Supabase depende de autorização (nada foi criado no banco).
- D8: o adaptador está pronto e testado, mas desligado (`D8_LIGADO = false`).
- Publicação continua bloqueada e separada da aprovação visual.

## Etapa 4 · “Navegar e capturar” — AINDA NÃO INTEGRAR

Aguardando a aprovação visual do Renato. Quando aprovada, a integração é **mais 1 linha** no `index.html`, logo depois da linha da etapa 3
(`integracao/sol-v11-captura.patch`):

```html
<script src="aprovacao-visual/captura/captura-no-estudio.js" data-captura="aprovacao-visual/captura/index.html"></script>
```

Efeito: aba “Navegar e capturar” no painel de prévia; o link “Abrir o sistema publicado” abre o sistema ali dentro (isolado);
a captura vai para “Marcar alterações”; o pedido entra na conversa. Reversão: tirar a linha. Ensaio: `integracao/ensaiar-sol-v11.sh`
(já aplica as duas linhas numa cópia descartável). Detalhes e limites: `captura/LEIA-ME.md`.

Complemento (tablet e 2 em 1): para o “Compartilhar → Solutions” do Android funcionar no Estúdio instalado, o `share_target`
de `captura/manifest.webmanifest` e o tratamento de `captura/sw-compartilhar.js` precisam ir para o manifest e o service
worker **do Estúdio** (escopo da raiz). Isso é decisão do D7 na integração; o D6 não cria manifest nem service worker na raiz.

