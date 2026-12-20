# Modos de visualização da área de trabalho — SOL v13 (Demanda 20, D7)

Pedido do Renato (por meio da Joana) em 20/12/2026, depois do primeiro teste real da SOL v12: "o sistema aberto está extremamente pequeno; as ferramentas estão comprimidas e o botão de captura não é facilmente identificado".
Ramo exclusivo `claude/d7-sol-v13-modos`, criado a partir do main publicado (`aba1ad3`, SOL v12).
**Situação: PRÉVIA PARA APROVAÇÃO VISUAL DO RENATO.** Sem merge e sem publicação até a aprovação.

## O que muda

| # | Pedido | Como ficou |
|---|---|---|
| 1 | Modos de visualização | **Estúdio completo** (o layout pessoal de sempre); **Desenvolvimento 30/70** (menu oculto, conversa com 30% e sistema com 70%); **Sistema em tela cheia** (só o sistema, com uma faixa fina no topo; no tablet também esconde a barra do navegador); **Janela independente** (o sistema abre numa janela própria, `noopener` e `noreferrer`, sem ligação com o Estúdio, e o isolamento continua). |
| 2 | "Ampliar sistema" e "Voltar ao Estúdio" | "Ampliar sistema" é um botão azul em destaque no canto do painel do sistema. Na tela cheia, "Voltar ao Estúdio" é o primeiro botão da faixa. Esc também volta. |
| 3 | Ocultar tudo | Na tela cheia somem a barra de cima, o menu, a conversa e as abas. Os botões — e ⛶ de cada painel continuam valendo no Estúdio completo. |
| 4 | Manter tudo nas alternâncias | Os modos só trocam classes e larguras. Nenhum nó do Estúdio ou do D6 é recriado: projeto, navegação, rascunho, anexos e marcações ficam como estavam (teste M-04). "Voltar ao Estúdio" devolve o layout pessoal exato (M-03). |
| 5 | Atalhos | Teclado: Alt+1 Estúdio completo · Alt+2 30/70 · Alt+3 tela cheia · Alt+4 janela · Alt+M menu · Alt+C conversa · Alt+P sistema · Alt+K Marcar alterações · Alt+N Navegar e capturar · Esc volta · ? lista os atalhos. Funcionam também com o foco dentro das ferramentas do D6. Toque: botão "Modos" (menu grande, com "Ir para") e a faixa da tela cheia (alvos de 44 px). |
| 6 | Preferência por usuário e aparelho | Chave `sol_modo_v1:<usuário>:<toque\|mouse>-<paisagem\|retrato>`. O Galaxy Tab deitado e o Galaxy Tab em pé guardam escolhas separadas. Ao girar o tablet, o modo daquela posição volta sozinho. |
| 7 | Barra do D6 acessível sem cobrir | Enquanto a barra do D6 está deitada na parte de baixo, o sistema termina acima dela. A camada de desenho acompanha o sistema. A barra continua móvel, ocultável e vertical, como o D6 fez. Se ela não cabe numa linha, os outros botões ficam só com ícone e dica. |
| 8 | Capturar e Importar print bem identificados | Os dois sempre aparecem com nome, mesmo na barra compacta. "Capturar" fica azul. "Print" passa a se chamar "Importar print". No Android a captura direta da aba não existe: "Capturar" continua abrindo a folha do D6 com Compartilhar, Colar e Galeria (limitação do Android, tratada pelo D6). |
| 9 | Sem reescrever o D6 | Nenhum arquivo de `aprovacao-visual/` mudou (o teste M-08 compara com o main). Os ajustes visuais dos itens 7 e 8 são um estilo que o Estúdio põe por fora na captura, que é da mesma origem. O sistema do cliente continua isolado. |

Também: no tablet em pé (até 900 px), o botão "Apresentação" fica só com o ícone, para o avatar não ser cortado. Só a primeira linha de abas do painel do sistema desvia dos botões; as outras usam a largura toda.

## Arquivos

| Arquivo | Situação |
|---|---|
| `paineis/estudio-modos.js` / `.css` | novos: os modos, os botões, a faixa, os atalhos e a memória |
| `paineis/estudio-paineis.js` | 1.1.0: `ajustar()` e `usuario()` (só acréscimos; o resto igual) |
| `index.html` | +1 `<link>`, +1 `<script>`, +1 linha em `iniciar()` e identificação SOL v12 → **v13** |
| `paineis/gerar-previa.mjs`, `paineis/previa.html` | prévia v13 |
| `testes/modos/modos.test.mjs` | novo: 10 testes (M-01 a M-10) |
| `testes/conta`, `testes/paineis`, `testes/integracao-visual` | só a identificação v13 |
| D6, D8, Maestro, Sistema MR, clientes | **não alterados** |

## Testes (20/12/2026, neste ramo)

```
node --test testes/modos/modos.test.mjs                  # 10/10  (computador 1440×900, Galaxy Tab 1280×800 e 800×1280 com toque)
node paineis/gerar-previa.mjs && node --test testes/paineis/paineis.test.mjs   # 14/14
node --test testes/integracao-visual/integracao.test.mjs # 7/7
SDK_JS=<supabase.js> node --test testes/conta/conta.test.mjs   # 29/29
D8 (d65ff96) tela-e2e com o estudio-paineis.js 1.1.0     # 16/16
```

O Galaxy Tab foi simulado (tamanho de tela e toque). A S Pen e o tablet real ficam para o teste do Renato.

## Reversão

1. **Na hora:** `EstudioModos.desligar()` no console devolve a tela como era (M-10).
2. **Depois de publicado:** `git revert -m 1 <merge da v13>` volta à SOL v12. A preferência guardada (`sol_modo_v1:*`) fica sem uso.
3. **Sem publicar:** apague o ramo `claude/d7-sol-v13-modos`.
