# Pacote do "Acompanhamento D1–D8" para o D7 (21/12/2026, ajustes da Joana)

Ramo do D6: `claude/d6-acompanhamento-devs` · código em `ab76134` (saídas e este guia no commit seguinte).
Sem merge, sem implantação, sem banco. A integração é do D7, depois da aprovação do Renato.

## O que aplicar
1. A pasta `aprovacao-visual/acompanhamento/` inteira (só acrescenta; nenhum arquivo do D7 muda).
2. Uma linha no `index.html`, logo depois da linha da comparação (a mesma linha nas duas versões):

| SOL | Base conferida | Patch | sha256 |
|---|---|---|---|
| v16 | `claude/d7-sol-v16` 272b2e9 | `integracao/sol-v16-acompanhamento.patch` (+1/−0) | `3dcb5f614bbbc39c7fedac197295c76b1b4f621137f3cfeb5b267db8688ad25f` |
| v15 | `main` bcf76d9 | `integracao/sol-v15-acompanhamento.patch` (+1/−0) | `4708010609d0b7514b12b0186fe95215e257e2078a6071da02b5b69c577197c9` |

```
git apply aprovacao-visual/acompanhamento/integracao/sol-v16-acompanhamento.patch
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh     # no ramo do D6, antes
```
Reversão: `git apply -R` do mesmo patch (ou tirar a linha). Nada fica no banco; no aparelho ficam só a visão e o intervalo escolhidos (localStorage).

## Atributos da linha (todos opcionais)
`data-intervalo` (60 s; 0 desliga) · `data-antigo` (10 min) · `data-dias` (30) · `data-repos` · `data-registro` · `data-maestro`
(+ `data-maestro-cenario`, `data-maestro-simulado`) · `data-rotulo`. Detalhes em `INTEGRACAO.md`.

## Dependência: correção de largura (A-1)
Sem ela, em telas de 761 px ou mais, as telas de gestão (inclusive esta) ficam com largura 0. Correção de 1 linha em
`paineis/estudio-paineis.js`, testada no ramo isolado `claude/d6-correcao-largura-gestao` (1ed303e, base v16) e descrita em
`integracao/proposta-d7-gestao-largura.patch`.

## Conferido neste pacote
- Ensaio v16: 13/13 OK · ensaio v15: 12/12 OK (`saidas/ensaio-sol-v16.txt`, `saidas/ensaio-sol-v15.txt`).
- Núcleo 25/25 · navegador 11/11 (Galaxy Tab deitado e em pé, Dell notebook e em pé, Estúdio logado, demonstração,
  linha duplicada, Maestro e Registro, atualização automática, falha da Central, dados antigos) · mutações 48/48.
- Suítes do D7 com o patch: paineis 14/14, modos 10/10 (e com a correção A-1).

## Para o teste no aparelho (P-09)
Galaxy Tab deitado: os 8 cartões sem rolar e sem texto cortado no meio; tocar num cartão abre o detalhe; filtros das cinco situações;
trocar "Atualizar" para 5 min e conferir o horário "Lida …"; deixar a aba aberta além do limite para ver o alerta de dados antigos.
