# Aviso PIL-03 dentro da Central "Hoje" (D7, 23/12/2026)

**Ligado no HML**, por autorização do Renato em 23/12/2026, com o SQL do D1 já aplicado. Base: main 3a314c8. Módulo: D1 v1.1 dad5045 (ramo `entrega/ord-20261223-934rcjg7`), cópia exata. Parecer do D3 sobre 9857b70: apto para HML (solutions-tests 46562aa).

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

## O que mudou com a v1.1 (dad5045)
- **R-1:** sem o SQL ou sem acesso, a tela deixa de insistir a cada segundo.
- **R-2:** a resposta de um login antigo não derruba o login renovado.
- Resta o R-1b (baixo, D1): se o SQL chegar com a tela aberta e houver uma falha passageira, o aviso pode vir pela leitura de 10 s por até 5 min.

## O que mudou com a v1 (248504d)
- **V-2:** o encaixe deixou de tratar o login vencido por conta própria e passa `aoSessaoVencida` ao módulo; o Estúdio vai ao login uma vez (T09).
- **V-3:** com 403 ou 404, cartões, número e barra se limpam, sem faixa de erro (T14).
- **V-5:** impedimento repetido conta uma vez (T15).
- O visual não mudou. No `index.html`, só o comentário com o commit do D1.

## Ligar
SQL do D1 no HML e `data-ligado="1"` na linha de `estudio-aviso.js`: feitos em 23/12/2026. **SQL antes da tela; na volta, tela antes do SQL.**

## Prova real no HML (23/12/2026)
Galaxy Tab S9 na horizontal, ordem real do D1 no projeto `teste`, horários da Bahia.

| O que | Resultado |
|---|---|
| Conclusão gravada na Central | 15:50:39,831 |
| Pedido de leitura do aviso recebido no servidor | 15:50:40,402 |
| **Tempo de leitura** (da conclusão ao pedido) | **0,57 s**, fora do ciclo de 30 s: veio pelo sinal. Resposta do banco em mais 0,06 s |
| **Tempo de exibição** (até o aviso aparecer na tela) | **Não medido no HML.** Só no laboratório: mediana 114 ms, máximo 115 ms, da gravação à barra, com Realtime simulado |
| Botões de aprovação | Livres, confirmado pelo Renato |

A meta de 2 s foi atendida na leitura. É uma medida só.

**Limitação registrada (decisão do Renato, 23/12/2026):** o tablet é usado só na horizontal, com teclado físico. A prova na vertical fica para compatibilidade futura e não bloqueia a PIL-03. Na vertical já se sabe que o texto do aviso pode sair cortado (I-3) e que os botões da barra de cima andam 16 a 17 px (I-1). Não gastar acionamento só para esse teste.

## Desfazer
`data-ligado="0"` desliga. Tirar as duas linhas de script remove; as outras duas não fazem nada sem elas.
