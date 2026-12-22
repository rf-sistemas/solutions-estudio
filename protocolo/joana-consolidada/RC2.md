# Joana RC2: versão única para avaliação de homologação

D1, 22/12/2026. Ramo `claude/d1-joana-rc2`, a partir da candidata `f63fe7e`, que fica preservada no ramo `claude/d1-joana-candidata`.

Sem merge, sem implantação, sem banco compartilhado e sem despesa. Nenhum ramo de outro desenvolvedor foi alterado; os testes do D5 rodaram de um worktree destacado de `6627da0`.

**Conferência prévia:** não há correção mais nova do D4 para estes itens. Os ramos D4 mais recentes (`710d7ef`, `e93ad12`, `467dbe4`) tratam de Central e Motor e não mexem no adaptador. Por isso, a proposta do D5 foi aproveitada.

## Diferenças da RC2 em relação à candidata

| Item | Onde | Mudança |
|---|---|---|
| **A-1** (D5 F-12, P-01) | adaptador | A chave já tentada como **pedido** repete como pedido; o servidor devolve o mesmo protocolo pelo `pedido_id`. Antes, a 1ª mensagem era gravada de novo em outro protocolo quando a pessoa escrevia outra antes do reenvio. |
| **A-2** (D5 F-13) | adaptador | Enquanto a conversa não existe, **um envio por vez**: o 1º vira o pedido e os seguintes entram nele. |
| Proposta do D5 (`adaptador-primeira-mensagem.patch`) | adaptador | Refeita à mão sobre C-8, ou seja, `nova_conversa` e o recuo para a rota v4 continuam. |
| **Item 5** ("+ Nova") | adaptador + encaixe (C-11) | O "+ Nova" grava a hora (`joana_nova:<pessoa>:<projeto>`). O reenvio pela chave original é reconhecido (mesmo protocolo, nada duplica), mas a conversa encerrada **não** volta a ser a aberta, e a próxima mensagem abre um protocolo novo. |
| **A-5** (D5 F-14) | adaptador | `novidades()` repassa `responde_a`: a tela sabe a qual mensagem a Joana respondeu. |
| **A-6** (D5 C-14) | SQL `mensagem` (D4) | A mesma identificação com **outros anexos** passa a receber **409** ("o anexo novo não foi gravado; envie como mensagem nova"). Antes recebia 200 sem aviso. O caso do pedido novo com o mesmo texto e outro anexo já estava resolvido pela C-8. |

C-8 a C-12 e o PR 20 continuam iguais. As linhas sobre o dono estão em `origem-dos-arquivos/*.patch`, que o J-00 confere.

## Resultados

| Suíte | Candidata `f63fe7e` | **RC2** |
|---|---|---|
| **D5, 56 testes:** canal · fila C-7 · protótipo | 14 · **12** · **27** (caem F-12, F-13, P-01) | **14 · 14 · 28 = 56/56** |
| D5 C-14: mesma identificação com outro anexo | 200, sem aviso | **409** |
| D5 F-14: `responde_a` chega à tela | não | **sim** |
| Adaptador, item 5 (`testes/joana/rc2-adaptador.test.mjs`, R-01 a R-05) | 2/5 | **5/5**; sem a guarda do "+ Nova", o R-03 falha |
| D4, suíte completa (d4, d4v16, d4v16sem) | 175 · 86 · 86 | **175 · 86 · 86** |
| Validação conjunta ponta a ponta (função v1.5 real) | 12/12 | **12/12**; tela 3,3 / 3,6 / 4,6 s; 22/22 chamadas |
| Ida e volta no canal v4 de hoje (J-00 incluído) | 21/21 | **21/21** |
| PR 20 e PR 19 (histórico e caixa, nova conversa, conversa limpa, D5 integrado, prévia) | 16 · 4 · 6 · 2 · 7 | **16 · 4 · 6 · 2 · 7** |
| Painel do D6 (comunicação), rodadas completas | 10/10 | **3/3** (57/57 em cada) |

## Instalação (quando autorizada; mesma ordem do `ROTEIRO-HOMOLOGACAO.md`)

1. **Banco, D4:** `joana-estudio-d4/sql/d4_joana_estudio.sql` deste ramo, que agora inclui a A-6. Antes de aplicar, o login MCP da Joana tem de estar ativo.
2. **Banco, D1:** `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55.sql`.
3. **Função:** `joana-integral-tst` com `protocolo/joana-integral/v15/funcao/`.
4. **Rota:** `estudio-joana` com `joana-estudio-d4/rota/estudio-joana.ts`.
5. **Tela:** os arquivos abaixo.
   - `index.html`;
   - os 3 arquivos novos do PR 20 em `paineis/`: `estudio-caixa.js`, `estudio-formatacao.js` e `estudio-joana-historico.js`;
   - `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js`;
   - `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs`.

**Conferências e teste no Galaxy Tab:** valem os do `ROTEIRO-HOMOLOGACAO.md`, com dois passos a mais.

- **2b.** Mande **três primeiras mensagens seguidas** numa conversa nova. Esperado: as três ficam no **mesmo** protocolo.
- **3b.** Desligue a rede, envie a 1ª mensagem de uma conversa nova, ligue a rede e envie outra antes do reenvio. Esperado: a 1ª aparece **uma vez só**.

## Reversão (atualizada)

| Passo | Volta |
|---|---|
| Imediata | `protocolo/joana-integral/v11/desativar-tst.sql` |
| 5. Tela | republicar os arquivos da main `4e078b9`. Os 3 arquivos do PR 20 em `paineis/` deixam de ser carregados: o index da main não os referencia. |
| 4. Rota | rota v4 que está no ar hoje |
| 3. Função | `joana-integral-tst` com a v1.4 (`a34eacb`) |
| 2. Banco, D1 | `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55_volta.sql` |
| 1. Banco, D4 | `joana-estudio-d4/sql/d4_joana_estudio_volta_v5_para_v4.sql`. A A-6 está dentro de `estudio_joana(...)`, que essa volta reescreve. |

Chaves locais novas no aparelho, `joana_como_pedido:*` e `joana_nova:*`: a tela da main as ignora, e elas não precisam ser apagadas na volta.

## Impedimentos efetivos

1. **ZIP Joana-Solutions ainda não recebido:** a comparação com C-8 a C-12 continua pendente.
2. **Donos:** as propostas aos donos (C-8, C-9, C-10, A-1, A-2, A-5 e A-6 para o D4; C-11 e item 5 para o D8; C-11 e C-12 para o D7) precisam de aceite, senão a próxima atualização deles sobrescreve.
3. **Limite conhecido de A-1/A-2** (do D5, sem teste próprio): se a 1ª tentativa **não chegou** ao servidor e a 2ª mensagem já abriu a conversa, a 1ª abre uma conversa separada. Não duplica nem se perde.
4. **Implantação:** depende de autorização expressa do Renato.
