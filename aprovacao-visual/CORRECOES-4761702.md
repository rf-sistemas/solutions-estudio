# Correções prioritárias · parecer D5 `4761702` (Demanda nº 20)

Ramo: `claude/d6-correcoes-e7` (nasce do pacote definitivo da etapa 7, `28119bf`). Base de integração: SOL v14 do D7
(`claude/d7-sol-v14` @`3525978`). Interface aprovada preservada: nenhum botão, aba, cor ou fluxo novo; só avisos, contador e
recusas onde antes havia perda ou corte em silêncio. Sem merge, publicação, ativação ou despesas.

## 1. Achados: prévia `8066033` × pacote `28119bf` × nova candidata

| Achado | Prévia 8066033 | Pacote 28119bf | Candidata (este ramo) | Contraprova |
|---|---|---|---|---|
| E7-1 `src` do áudio sem escape na lista | aberto | aberto | **corrigido**: o núcleo só aceita data URL base64 limpo; a lista escapa e só mostra `<audio>` se o data URL é válido | `correcoes` E7-1, `e2e` K01, D5 Q-02/F-01 invertem |
| E7-3 hash e conteúdo do áudio | aberto | aberto | **corrigido**: contrato da etapa 6 (bytes de áudio pelo conteúdo, estrutura inteira, SHA-256 dos BYTES = informado; 400/409/413/415/422) | `correcoes` E7-3, D5 Q-01 inverte |
| E7-2 armazenamento cheio perde o trabalho | aberto | aberto | **corrigido**: imagens e áudios > 32 KB vão para o IndexedDB `sol-d6-armazem`; aviso fixo e nova tentativa se não couber; gravação recusada com menos de 12 MB livres | `e2e` K02 (4 × 1,8 MB + marcação: tudo volta) e K03 (localStorage cheio) |
| E7-4 pinça curta vira desfazer | aberto | aberto | **corrigido**: distância entre os 2 primeiros dedos não pode mudar > 10 px | `correcoes` E7-4, D5 Q-07 inverte |
| E7-5 palma + dedo = 2 dedos | aberto | aberto | **corrigido**: contato largo ou dedos > 260 px afastados cancelam o gesto | `correcoes` E7-5, D5 Q-08 inverte |
| E7-6 dedo de 30 px é palma | aberto | aberto | **corrigido**: palma ≥ 44 px ou ≥ 1600 px²; calibrável por aparelho (`sol-d6-palma`) | `correcoes` E7-6, D5 Q-10 inverte |
| E7-7 Sair apaga os atalhos | — | — | do D7 (ver §4) | — |
| E7-8 texto > 2000 cortado calado | aberto | aberto | **corrigido**: contador; acima do limite o Salvar desliga e diz quanto tirar; o núcleo recusa com o tamanho | `correcoes` E7-8, `e2e` K04, D5 Q-03 inverte |
| E7-9 anotação órfã no pacote | aberto | aberto | **corrigido**: fora da tela não vai no pacote nem na lista; sem volta possível é descartada com registro `descartou_anotacoes` | `correcoes` E7-9, D5 Q-04 inverte |
| C-1 todo logado é revisor | aberto | aberto | **corrigido**: decide só quem está em `data-revisores` (marcação e comparação); os demais logados entram como desenvolvedor | `correcoes` C-1, `e2e` K05/K07, D5 X-04 inverte |
| C-2 decisão só no aparelho | coordenação | coordenação | segue com a coordenação (registro no servidor) | — |
| C-3 cadeia FNV sem chave | aberto | aberto | **corrigido no aparelho**: cadeia SHA-256 com sal aleatório no 1º evento; ao abrir, rodadas, decisões, comentários e regiões são conferidos contra o registro; casos FNV antigos ainda abrem | `correcoes` C-3 (3 testes), D5 C05 inverte |
| C-4 hash sobre o texto do data URL | aberto | aberto | **corrigido**: SHA-256 dos bytes; o do texto fica só para reconhecer casos guardados antes | `correcoes` C-4, `e2e` K06, D5 X-04 inverte |
| I-1 WebM/WAV/MP3/WebP cortados aceitos | aberto | aberto | **corrigido**: estrutura percorrida (EBML, RIFF, quadros MPEG, páginas Ogg, caixas MP4) | `correcoes` I-1 (amostras reais), D5 A07 inverte |
| I-2 GIF cortado com 0x3B no fim | aberto | aberto | **corrigido**: blocos do GIF percorridos até o terminador | `correcoes` I-2, D5 A06b inverte |
| I-5 partes 2..n sem referência | aberto | aberto | **corrigido**: grupo `G-…`, “parte i/n”, começo do texto e aviso `continuacao` | `correcoes` I-5, D5 A10 inverte |
| I-6 emoji partido no corte | aberto | aberto | **corrigido**: o corte nunca separa um par substituto | `correcoes` I-6, D5 A14 inverte |

## 2. Limites (o que a correção NÃO garante)

- **C-3:** sem segredo no servidor, quem tem o aparelho e conhece o formato ainda pode refazer um histórico inteiro coerente. A correção
  pega edição do estado, cópia de registro de outra comparação e troca de decisões; prova forte depende do C-2 (coordenação).
- **E7-2:** o IndexedDB também tem cota. Se o navegador recusar, o trabalho fica na aba, o aviso fica na tela e cada mudança tenta de novo.
- **E7-6 / E7-4 / E7-5:** limites medidos em simulação; a calibragem final é o P-06 nos aparelhos reais.
- **Fixtures do D5:** `webm()`, `mp3()` e `wav()` com bytes aleatórios e o GIF sintético não são arquivos válidos. Com a I-1 eles agora vão
  para `preservados` (422) — por isso A01, A05, A12 e X-03 do D5 falham na candidata. Amostras reais para o D5 trocar: `teste/amostras/`.
  X-02 do D5 falha porque `usuario.a` não está em `data-revisores` (é o C-1 funcionando). F-04 do D5 usa áudio falso (agora recusado);
  a medida equivalente com áudio real é a K02.

## 3. Arquivos

| Arquivo | Mudança |
|---|---|
| `prototipo/aprovacao-core.js` | E7-3, E7-8, E7-9 (`conferirAudio`, `ANOTACAO_MAX_TEXTO`, `limparOrfas`) |
| `prototipo/armazem-d6.js` (novo) | E7-2 |
| `prototipo/index.html` | E7-2 (armazém), C-1 (papel pela ponte) |
| `produtividade/produtividade-core.js` | E7-4, E7-5, E7-6 (`calibrar`) |
| `produtividade/produtividade-marcacao.js` | E7-1, E7-2 (espaço livre), E7-3 (hash dos bytes), E7-8 (contador) |
| `anexos/integridade-anexos.js` | I-1, I-2, I-5, I-6 |
| `comparacao/comparacao-core.js` | C-3 |
| `comparacao/index.html` | C-1, C-4 |
| `comparacao/comparacao-no-estudio.js`, `integracao/d6-no-estudio.js` | C-1 (`data-revisores`, `papelDe`) |
| `teste/correcoes-4761702.test.cjs`, `teste/correcoes-4761702-e2e.mjs` | contraprovas |
| `teste/amostras/` | arquivos reais (Chrome MediaRecorder e ffmpeg) |
| `integracao/sol-v14-correcoes.patch`, `integracao/ensaiar-sol-v14-correcoes.sh` | candidata contra a v14 e ensaio |

## 4. Para o D7 (sem alterar nada dele)

- `index.html`: 2 linhas (atributos nas pontes) — `data-produtividade="1" data-revisores="renato.couto"` e `data-revisores="renato.couto"`.
- No Sair: apagar também o IndexedDB `sol-d6-armazem` (como já faz com `sol-comparacao`). O D6 limpa sozinho os áudios de quem saiu
  na próxima abertura (`ArmazemD6.limparDeQuemSaiu`), mas o apagar no Sair é mais rápido.
- E7-7: se o D7 quiser manter os atalhos depois do Sair, basta excluir `sol-d6-estudio-atalhos-v1:` do padrão `/^sol-d6-/`.
- Teste M-08 (modos): com o patch aplicado ele acusa os arquivos do próprio patch. Esperado até a integração.
