# Aviso PIL-03 dentro da Central "Hoje" (D7, 23/12/2026)

**Laboratório, desligado.** Nada publicado, mesclado, aplicado ou ligado no HML. Base: main 3a314c8. Módulo: D1 e1fe74c, cópia exata. Parecer: D3 8356387 (apto para integrar em laboratório; HML só depois de V-1, V-2 e V-3).

## O que muda na tela, quando ligado
- O aviso chega na **barra de cima**, no lugar da pesquisa, por 20 s com a página à vista. Um toque abre a Central "Hoje".
- Os cartões do D1 ficam na Central, num bloco **abaixo de "Precisa de você"**. O número do botão "Hoje" passa a contar os avisos abertos.
- Com o sistema em tela cheia, o aviso vai para a faixa de cima. No tablet em pé, vira um número no "Voltar ao Estúdio".
- Em Apresentação, o aviso não aparece na barra.
- Nada flutua sobre a tela. Os botões Pedir ajuste, Aprovar, Publicar, Rejeitar e Cancelar não mudam de código nem de lugar.

## Arquivos
| Arquivo | Papel |
|---|---|
| `aviso-imediato/aviso-imediato.js`, `CONTRATO.md` | Do D1, sem alteração |
| `paineis/estudio-aviso.js` | O encaixe do D7 |
| `paineis/estudio-dia.js` 2.5.0 e `.css` | `EstudioDia.anexar()`: bloco de outro componente na Central |
| `index.html` | 2 scripts, 1 linha no `iniciar`, 1 no `sair` |

O patch `encaixe/index-html.patch` do D1 **não** deve ser aplicado junto: ele inicia o módulo solto, no canto da tela.

## Trocar pela versão corrigida do D1
1. `git fetch origin && bash testes/aviso-hoje/trocar-versao.sh <commit>`: confere os hashes do D1 e troca só os dois arquivos dele.
2. `DEPS=<pasta> bash testes/aviso-hoje/rodar.sh` (T01–T13) e `... rodar.sh d1` (a suíte de tela do D1).

O T12 falha se a versão nova mudar o que o encaixe usa. O SQL (V-1, V-6, V-7) não está neste ramo: continua no do D1.

Para o D1:
- **V-2:** o encaixe já leva ao login quando a leitura falha com `erro.status === 401` ou "JWT expired". Basta manter a mensagem ou pôr o `status` no erro. Se o módulo tratar isso sozinho, as duas saídas convivem.
- **V-3:** com o encaixe, a faixa "sem conexão" só aparece dentro da Central. A causa continua no módulo, com o D1.

## Ligar (nada disso foi feito)
Versão corrigida → D3 confere → Renato autoriza o SQL no HML → `data-ligado="1"` na linha de `estudio-aviso.js` → prova real. **SQL antes da tela; na volta, tela antes do SQL.**

## Desfazer
`data-ligado="0"` desliga. Tirar as duas linhas de script remove; as outras duas não fazem nada sem elas.
