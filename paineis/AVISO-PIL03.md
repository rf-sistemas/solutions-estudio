# Aviso PIL-03 dentro da Central "Hoje" (D7, 23/12/2026)

**Laboratório, desligado.** Nada publicado, mesclado, aplicado ou ligado no HML. Base: main 3a314c8. Módulo: D1 v1 248504d (ramo `claude/d1-pil03-v1`, com V-1 a V-8 tratados), cópia exata. Parecer do D3 sobre a versão anterior: 8356387. **A v1 e este encaixe aguardam a validação final do D3.**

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

## Trocar a versão do D1
1. `git fetch origin && bash testes/aviso-hoje/trocar-versao.sh <commit>`: confere os hashes do D1 e troca só os dois arquivos dele.
2. `DEPS=<pasta> bash testes/aviso-hoje/rodar.sh` (T01–T15) e `... rodar.sh d1` (a suíte de tela do D1).

O T12 falha se a versão nova mudar o que o encaixe usa. O SQL (V-1, V-6, V-7) não está neste ramo: continua no do D1.

## O que mudou com a v1 (248504d)
- **V-2:** o encaixe deixou de tratar o login vencido por conta própria e passa `aoSessaoVencida` ao módulo; o Estúdio vai ao login uma vez (T09).
- **V-3:** com 403 ou 404, cartões, número e barra se limpam, sem faixa de erro (T14).
- **V-5:** impedimento repetido conta uma vez (T15).
- O visual não mudou. No `index.html`, só o comentário com o commit do D1.

## Ligar (nada disso foi feito)
D3 valida → Renato autoriza o SQL no HML → `data-ligado="1"` na linha de `estudio-aviso.js` → prova real. **SQL antes da tela; na volta, tela antes do SQL.**

## Desfazer
`data-ligado="0"` desliga. Tirar as duas linhas de script remove; as outras duas não fazem nada sem elas.
