# Editor de vídeo · laboratório

ORD-20261230-L34WSDND · TSK-20261230-3XFNRZ · demanda nº 49. **Nada publicado, nada ligado ao Estúdio, nenhum arquivo existente alterado.** Sem serviço pago e sem biblioteca de terceiros.

## Testar (titular)
1. Baixe `editor-video-teste.html` (um arquivo só) e abra no Chrome ou no Edge.
2. "Abrir arquivo" (ou arraste o vídeo), ou cole um link.
3. Na linha do tempo, arraste as alças azuis para selecionar. Depois: **Cortar seleção**, **Manter só a seleção** ou **Salvar trecho**. Toque num corte para trazê-lo de volta.
4. Pare num quadro e toque em **Congelar imagem** (3 s; o tempo muda no painel). O que desenhar ali aparece só no congelado.
5. Escolha livre, realce, linha, seta, retângulo, elipse ou texto e desenhe sobre o vídeo. "Aparece em / some em" controla o tempo.
6. **Exportar vídeo** (inteiro ou um trecho), **Salvar imagem do quadro** ou **Salvar projeto** (para continuar depois).

Para links do YouTube, abra por http (`python3 -m http.server` na pasta, depois `http://localhost:8000/index.html`): aberto direto do disco, o YouTube pode recusar o player.

Atalhos: espaço, ← →, Shift+← →, Home, I / O (início e fim), F (congelar), V P H L A R E T (ferramentas), Delete, Ctrl+Z / Ctrl+Y.

## O que cada fonte permite
| Fonte | Tocar, cortar, congelar, marcar, salvar projeto | Exportar vídeo e imagem |
|---|---|---|
| Arquivo do aparelho | sim | sim |
| Link direto (.mp4, .webm), site que permite cópia (CORS) | sim | sim |
| Link direto, site que não permite | sim | não: a tela explica e pede o arquivo |
| YouTube | sim | não: o YouTube não entrega a imagem à página |
| Vimeo, Drive, Instagram, TikTok, Facebook, X | não: a tela pede para baixar o vídeo | — |

## Como funciona
- `editor-core.js`: regras sem tela (cortes, roteiro, marcas, links, projeto). `editor.js`: tela. O original nunca é alterado.
- O vídeo fica no aparelho. O rascunho (cortes, textos e desenhos, sem o vídeo) fica no `localStorage` do navegador.
- A exportação regrava em tempo real (1 min de vídeo = 1 min), com som; o congelado sai em silêncio. Sai MP4 quando o navegador grava MP4; senão, WebM. Com a aba escondida, a gravação espera.
- `editor-video-teste.html` é gerado por `gerar-arquivo-unico.mjs`; o teste falha se ele ficar velho.

## Testes
`testes/rodar.sh`: 11 do núcleo e 15 da tela, no Chromium. Os de exportação abrem o arquivo gerado e conferem cor, duração, som e desenho em cada instante. Saída em `evidencias/rodar.txt`; capturas e `exportado.webm` na mesma pasta.

## Não provado aqui
- **YouTube real:** a rede deste ambiente bloqueia o YouTube. O teste T-09 usa um player simulado com o mesmo protocolo.
- **MP4 (H.264), na entrada e na saída:** o Chromium de teste não traz esse codec; tudo foi provado com WebM. Conferir no Chrome/Edge com um MP4 real.
- **Galaxy Tab, S Pen e Safari reais:** só tamanhos de tela e toque simulados. Segundo plano durante a exportação também não foi testado.
- A mensagem anterior do titular, com a lista completa de requisitos, não veio na ordem. A entrega segue o objetivo e o plano escritos na ordem e na tarefa.

## Correção do link com "%" (D4, 30/12/2026)
Link direto com `%` solto no nome (`…/100%.webm`) deixava "Abrindo o link…" preso (achado do D3 na ORD-20261230-S8CT74A1). O nome agora sai de `nomeDoLink`, em `editor-core.js`: se não der para decodificar, fica como veio. Testes N-12 e T-16; prova em `evidencias/rodar-link-porcento.txt`, com o código antigo falhando no T-16. Nada mais mudou no editor.
