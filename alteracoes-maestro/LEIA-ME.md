# Alterações do Maestro · SOL20-BOTAO-01 (D7, Demanda 20)

Tela de revisão de uma alteração feita pelo Maestro. **Prévia com dados fictícios.** Não está ligada ao Estúdio, ao Maestro nem à Central.
Base: `main` 4e078b9 (com o PR 19). Só arquivos novos, nestas duas pastas: `alteracoes-maestro/` e `testes/alteracoes-maestro/`.

Abrir: servir a raiz do repositório e entrar em `/alteracoes-maestro/index.html`.

| Arquivo | O que faz |
|---|---|
| `alteracoes-core.js` | regras de decisão, sem tela e sem rede |
| `alteracoes-tela.js`, `alteracoes.css`, `index.html` | comparação, destaques e botões |
| `piloto.js` | dados fictícios do piloto |

## Regras
1. Auditoria favorável, depois aprovação, depois autorização, depois publicação. Nenhuma etapa pula a anterior.
2. Aprovar não publica. A autorização é um passo separado, com confirmação.
3. Auditoria, aprovação e autorização valem só para a proposta e o SHA-256 em que foram dadas.
4. Parecer retirado, ajuste pedido ou proposta nova derrubam a aprovação e a autorização, e elas não voltam sozinhas.
5. "O que mudou" é medido nas duas telas desenhadas (estilo calculado e posição). O que não foi pedido aparece como "Não pedida".

## Limites
- As decisões ficam só no navegador (`sol_alteracoes_maestro_v1:*`). Não há login: o nome "Renato" é fixo na prévia.
- Auditoria, nova proposta e publicação são simuladas. A trava é da tela; em uso real ela precisa existir também no servidor.
- O pedido diz só "cinza"; o tom #6B7280 foi escolha do D7.
- A medição compara telas em HTML. Para prints, continua valendo a comparação por imagem do D6 (`aprovacao-visual/comparacao`), que não foi alterada.

## Encaixe futuro
Cada decisão emite `maestro:decisao` no `document`: `{ acao, codigo, proposta, sha256, simulado: true }`. Ninguém escuta o evento hoje.
Para ligar de verdade faltam: a origem das versões anterior e proposta, o parecer real da auditoria e o registro da decisão com a pessoa autenticada.

## Testes
`node --test testes/alteracoes-maestro/alteracoes.test.mjs` (`FOTOS=<pasta>` grava os prints).
