# Painéis redimensionáveis do Estúdio — Demanda 20 (D7)

Pedido da Joana (coordenação geral) a partir do print do Renato, 20/12/2026. Ramo exclusivo `claude/d7-paineis-estudio`.

> **SOL v12 (integração visual, ramo `claude/d7-integracao-visual`):** ver `paineis/INTEGRACAO-VISUAL.md`.

**Situação: PUBLICADO como SOL v11** (PR #6, merge 418354e, 20/12/2026), depois da aprovação do Renato às 16:30 UTC.

## O que o componente faz

| # | Pedido | Como ficou |
|---|--------|-----------|
| 1 | Divisórias verticais móveis | As duas divisórias (menu \| conversa \| prévia) arrastam. Linha fina com uma alça; a área de toque é larga. |
| 2 | Redimensionar os três painéis | Menu de 72 a 480 px (abaixo de 160 px vira modo ícones); conversa com no mínimo 340 px; prévia com no mínimo 388 px na SOL v12 (era 300 na v11; 388 = mínimo das ferramentas do D6). |
| 3 | Ocultar, reabrir e maximizar | Cada painel tem botões no canto superior direito: ocultar (—) e maximizar/voltar. Painel oculto deixa uma aba na borda para reabrir. "Restaurar padrão" (↺) fica no menu. |
| 4 | Redistribuição automática | Ao ocultar, maximizar ou mudar o tamanho da janela, o espaço vai para os painéis abertos. Nunca fica nenhum painel aberto a menos. |
| 5 | Mouse, dedo e caneta | Pointer Events, com `touch-action:none` e captura do ponteiro. Em tela de toque, a área da divisória tem 28 px e os botões têm 36 px. Também funciona pelo teclado: setas (Shift = passo maior), Home/End e Enter (padrão). Duplo clique volta ao padrão. |
| 6 | Memória por usuário | Fica em `localStorage` com a chave `sol_paineis_v1:<usuário>`. Guarda larguras, painéis ocultos, painel maximizado, prévia aberta e menu recolhido. |
| 7 | Preservar conversas, anexos, textos e prévias | O componente NUNCA recria nem move nós do Estúdio. Só troca variáveis CSS e classes do `<body>`; os controles ficam numa camada própria. O teste P-08 confere os mesmos nós, o texto, o anexo e que a prévia não recarrega. |
| 8 | Identidade visual | Usa as variáveis do Estúdio (`--azul`, `--marinho`, `--borda`…). O teste P-13 compara as cores, fontes e cantos de 10 elementos com o `index.html` atual: são iguais. |
| 9 | Prévia navegável | `paineis/previa.html` (é gerada; ver abaixo) abre no modo demonstração. Para testar a memória de outro usuário, use `?usuario=joana`. |

Abaixo de 761 px de largura (celular), o componente se desliga e o layout de celular do Estúdio continua igual.
De 761 a 1280 px (tablet na horizontal), a prévia deixa de ser gaveta sobreposta e passa a ser painel lado a lado, também redimensionável.

## Arquivos

| Arquivo | Situação |
|---------|----------|
| `paineis/estudio-paineis.js` | novo: o componente (sem dependências) |
| `paineis/estudio-paineis.css` | novo: o estilo, que só vale com `body.ep-ativo` |
| `paineis/gerar-previa.mjs` | novo: gera a prévia a partir do `index.html` atual, sem alterá-lo |
| `paineis/previa.html` | novo: a prévia, gerada |
| `paineis/integracao.patch` | novo: as 3 linhas que ligam o componente no `index.html` (já aplicadas neste ramo; servem também para a reversão) |
| `testes/paineis/paineis.test.mjs` | novo: 14 testes (3 do núcleo e 11 em navegador real) |
| `index.html` | alterado: +1 `<link>`, +1 `<script>`, +1 linha em `iniciar()` e identificação SOL v9 → v11 (a v10 é a do D1, ec0bc55) (rf-versao, rf-data, SISTEMA) |
| `testes/conta/conta.test.mjs` | PS-17 passa a esperar SOL v11 (só a identificação). A suíte da conta passou 29/29 com o index integrado. |
| D8, Maestro, Sistema MR | **não alterados** |

## Testes

```
node paineis/gerar-previa.mjs
node --test testes/paineis/paineis.test.mjs        # resultado em 20/12/2026: 14/14
```

## Integração (feita neste ramo depois da aprovação)

```
git apply paineis/integracao.patch     # +1 <link>, +1 <script>, +1 linha em iniciar()
```
A série do SOL subiu de v9 para v11 (o número v10 está reservado à SOL v10 do D1, ec0bc55) (rf-versao, rf-data e SISTEMA.versao/data, que alimenta o console e o selo).

## Procedimento de reversão

1. **Na hora, sem publicar nada:** no console, `EstudioPaineis.desligar()` devolve a tela como era (P-12).
2. **Depois de integrado:** reverta o commit da integração (`git revert <commit>`). Isso remove as 3 linhas, volta a identificação para SOL v9 e devolve o Estúdio ao layout anterior. O teste P-14 confirma que, sem as 3 linhas, não sobra nada do componente. A pasta `paineis/` pode continuar no repositório, porque nada a carrega.
3. **Descartar tudo:** apague o ramo `claude/d7-paineis-estudio`. Ele não tem merge nem publicação.
4. **Preferências salvas:** a chave `sol_paineis_v1:*` no navegador é ignorada quando o componente não está carregado. O componente também mantém em acordo as chaves do próprio Estúdio (`sol_semdev`, `sol_recolhido`), que continuam válidas sem ele.
