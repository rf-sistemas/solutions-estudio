# Pacote do "Acompanhamento D1–D8" para o D7 (21/12/2026, monitoramento de atividade)

Ramo do D6: `claude/d6-acompanhamento-devs`. Sem merge, sem implantação, sem banco. A integração é do D7, depois da aprovação do Renato.
**Não muda nada do que o D7 já tem**: a linha no Estúdio é a mesma das entregas anteriores; os atributos novos são opcionais.

## O que aplicar
1. A pasta `aprovacao-visual/acompanhamento/` inteira (só acrescenta; nenhum arquivo do D7 muda).
2. Uma linha no `index.html`, logo depois da linha da comparação:

| SOL | Base conferida | Patch | Ensaio |
|---|---|---|---|
| v16 | `main` b56fc83 (v16 com a A-1 do D7, 91f208c) | `integracao/sol-v16-acompanhamento.patch` (+1/−0) | 12/12 OK |
| v15 | `bcf76d9` | `integracao/sol-v15-acompanhamento.patch` (+1/−0) | ver `saidas/ensaio-sol-v15.txt` |

```
git apply aprovacao-visual/acompanhamento/integracao/sol-v16-acompanhamento.patch
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh     # no ramo do D6, antes
```
Reversão: `git apply -R` do mesmo patch (ou tirar a linha).

## Atributos da linha (todos opcionais)
Já existentes: `data-intervalo` (60 s; 0 desliga) · `data-antigo` (10 min) · `data-dias` (30) · `data-repos` · `data-registro` ·
`data-maestro` (+ `data-maestro-cenario`, `data-maestro-simulado`) · `data-rotulo`.
Novos (monitoramento): `data-sessoes` (leitura das sessões manuais pela Central) · `data-sessoes-registrar` (liga a gravação pelo POST
da Central) · `data-alerta-min` (60). **Só acrescentar depois que o D1 publicar as rotas** (ver `DEPENDENCIAS-FUNCIONAMENTO-REAL.md`).

## Conferido neste pacote
- Núcleo 32/32 · navegador 13/13 (Galaxy Tab deitado e em pé, Dell notebook e em pé, Estúdio logado, demonstração, linha duplicada,
  Maestro e Registro, atualização automática, monitoramento na prévia, sessões no Estúdio com gravação simulada) · mutações 71/71 · SQL 22/22.
- Suítes do D7 com o patch na v16: paineis 15/15, modos 10/10.

## Não duplica o D8
O D8 segue com a validação ponta a ponta. Aqui só há os testes do próprio painel.
