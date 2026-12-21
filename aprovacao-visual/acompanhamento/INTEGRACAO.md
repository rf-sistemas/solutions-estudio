# Integração do "Acompanhamento D1–D8" na SOL v15 / v16 — guia para o D7

Ramo do D6: `claude/d6-acompanhamento-devs` (base `main` bcf76d9 = SOL v15). Sem merge, sem implantação, sem banco.

## O que entra
1. A pasta `aprovacao-visual/acompanhamento/` inteira (só acrescenta; nenhum arquivo do D7 ou de outro desenvolvedor muda).
2. **1 linha** no `index.html`, logo depois da linha da comparação (a mesma linha nas duas versões):
   - SOL v15 (`main` bcf76d9): `integracao/sol-v15-acompanhamento.patch` (+1/−0);
   - SOL v16 (`claude/d7-sol-v16` 272b2e9, com etapa 8 e ressalvas): `integracao/sol-v16-acompanhamento.patch` (+1/−0).

```
git apply aprovacao-visual/acompanhamento/integracao/sol-v16-acompanhamento.patch     # ou sol-v15-…
```

A linha liga o item "Acompanhamento D1–D8" no menu de gestão, depois de "Desenvolvimento". Atributos opcionais:
| Atributo | Padrão | Para quê |
|---|---|---|
| `data-dias` | 30 | período lido da Central (cai para 7 se o servidor recusar) |
| `data-intervalo` | 60 | segundos entre leituras com a vista aberta e a aba visível (0 desliga). O operador muda no quadro: desligada, 1, 2, 5 ou 15 min |
| `data-antigo` | 10 | minutos até o quadro avisar "dados antigos" (com atualização ligada vale o maior entre ele e 2 intervalos) |
| `data-repos` | `rf-sistemas/solutions-estudio` | repositórios públicos para o sinal dos ramos `claude/dN-*` (vazio desliga) |
| `data-registro` | — | URL de um JSON do Registro de Agentes do D7: lista REGISTRO-AGENTES/2 (inteira ou resumida `{id, apelido, papel, situacao, bloqueado, tipos, canais}`) ou `{agentes:[…]}` |
| `data-maestro` | — | URL de um JSON com a saída de `distribuir()` do Maestro do D1 (MAESTRO-DISTRIBUICAO/1) |
| `data-maestro-cenario` | — | escolhe um cenário num arquivo de simulação (`{A:{…}, B1:{…}}`) |
| `data-maestro-simulado` | — | `1` marca a leitura como SIMULAÇÃO (também vale `"simulado": true` no JSON) |
| `data-rotulo` | Acompanhamento D1–D8 | texto do menu |

## O que o painel lê (só leitura, com a sessão do operador)
- `pts("/pts/v1/painel/central?dias=N")` e `pts("/pts/v1/painel/resumo")` (as mesmas da Central e da aba Agentes).
- `rest("aprovacoes_classe…")` e `rest("demandas…")`.
- `https://api.github.com/repos/<repo>/activity?activity_type=push` sem credencial.
- Sessões manuais (opcional): `pts(data-sessoes)`, por exemplo `/pts/v1/painel/sessoes?horas=48` (rota a publicar pelo D1).
- Nenhuma escrita, exceto, se `data-sessoes-registrar` for ligado, o POST da sessão manual pela rota da Central (E-SOL-07). O quadro (iframe da mesma origem) recebe só os dados lidos; o token nunca sai do Estúdio (E-SOL-01, E-SOL-07).
- Modo demonstração: aviso, nenhum dado fictício, nenhuma leitura (E-SOL-03).

## Mensagens entre a ponte e o quadro (mesma origem)
`acompanhamento:pronto {segundos}` e `acompanhamento:intervalo {segundos}` (quadro → ponte; só 0, 60, 120, 300, 900),
`acompanhamento:atualizar` (quadro → ponte), `acompanhamento:entrada {entrada, config:{intervaloS, antigoMin}}` e
`acompanhamento:aviso` (ponte → quadro). Monitoramento: `acompanhamento:sessao {evento}` (quadro → ponte, só com gravação ligada),
`acompanhamento:resumo {resumo}` (quadro → ponte, ao abrir o resumo; fica em `AcompanhamentoNoEstudio.resumo()`), e a entrada passa a levar
`sessoes`, `alertaSemAtualizacaoMin` e `registrar {modo: real|off}`. O token nunca vai ao quadro.

## Monitoramento D1–D8 (21/12, prioridade máxima) — atributos novos, todos opcionais
| Atributo | Padrão | Efeito |
|---|---|---|
| `data-sessoes` | (ausente) | rota da Central com as sessões manuais (`SESSAO-MANUAL/1`); ausente = fonte "pendente" |
| `data-sessoes-registrar` | (ausente) | rota do POST da sessão manual; ausente = botão "Sessão manual" indisponível no Estúdio |
| `data-alerta-min` | 60 | minutos sem atualização de uma atividade aberta até o alerta ⚠ (5–1440) |
Só aceitam caminhos `/pts/v1/…` (nada de URL externa). Contrato completo e papéis de D1 e D4: `sessoes/CONTRATO-SESSOES-MANUAIS.md`.
O que falta para funcionar de verdade: `DEPENDENCIAS-FUNCIONAMENTO-REAL.md`. Levantamento das fontes: `FONTES-AUTOMATICAS.md`.

## Maestro do D1 e Registro do D7 (preparado)
Nenhum dos dois está publicado como rota do Estúdio hoje. Quando estiverem, basta acrescentar os atributos na mesma linha, por exemplo
`data-registro="registro-agentes/registro.json" data-maestro="maestro/distribuicao.json"`. Os dois aparecem em "Fontes desta leitura";
se o arquivo faltar ou vier em outro formato, a fonte aparece como falha e o painel continua (E-SOL-05). O Maestro sugere; o painel
só mostra a sugestão e os avisos (especialista indisponível etc.) no detalhe do desenvolvedor. Quem decide é a coordenação.

## Achado A-1 (D7, independente desta entrega)
No `main` atual (bcf76d9), com tela de 761 px ou mais e os painéis ligados, **qualquer tela de gestão** ("Painel geral", "Desenvolvimento", "Equipe"…) fica com largura 0: o menu ocupa a tela inteira. Causa: `paineis/estudio-paineis.js`, `visiveis()` só conta a conversa (`.chatcol`) como área central; nas telas de gestão não há `.chatcol`, e `calcular()` cai em "só o menu à vista" (`lado = total`). Telas: `saidas/achado-gestao-v15.png` × `saidas/achado-gestao-corrigido.png`; teste E-SOL-00.

**Atualização 21/12 (tarde): o D7 integrou a correção na v16 (91f208c), que já é o `main` b56fc83.** O ensaio v16 confere que ela está na base.

Histórico: continuava na v16 272b2e9. **Testado em ramo isolado** `claude/d6-correcao-largura-gestao` (base v16 + a linha): as 12 telas de gestão passam de 0 px para a largura útil no Dell (1016 px), no Galaxy Tab deitado (874 px), em 1920 (1656 px) e no Dell em pé (728 px); retrato 712 px e tela de conversa ficam idênticos; suítes do D7 paineis 14/14, modos 10/10, integração visual 7/7, etapa 7 6/6. Com a correção, os 8 cartões cabem no Estúdio do Galaxy Tab deitado sem nenhuma troca.

Proposta (arquivo do D7, decisão do D7): `integracao/proposta-d7-gestao-largura.patch`, 1 linha: nas telas sem `.chatcol`, `#conteudo > .vista` conta como área central. Com ela, `testes/paineis` e `testes/modos` do D7 continuam passando (ensaio). Sem ela, o acompanhamento funciona no tablet em retrato e abaixo de 761 px, mas some no notebook, como as demais telas de gestão.

## Ensaio
```
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh   # BASE padrão origin/main (v16, b56fc83)
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v15-acompanhamento.sh   # BASE padrão bcf76d9 (main da v15)
bash aprovacao-visual/acompanhamento/sessoes/sql/ensaiar-sql.sh                       # SQL proposto em Postgres 16 descartável
```
Num `main` de laboratório: confere que a entrega só acrescenta a pasta, aplica o patch (+1/−0), confere a convivência com as candidatas do D6 ainda não integradas (etapa 8 `sol-v15-demandas.patch` e ressalvas `sol-v15-ressalvas-e7.patch`), roda os testes do acompanhamento, as suítes `paineis` e `modos` do D7 (com o patch e com a proposta A-1) e a reversão. Saídas em `saidas/ensaio-sol-v15.txt` e `saidas/ensaio-sol-v16.txt` (na v16, confere também que as pontes da etapa 8 e da comparação continuam uma vez cada).

## Reversão
`git apply -R aprovacao-visual/acompanhamento/integracao/sol-v15-acompanhamento.patch` (ou tirar a linha). Nada fica no banco nem no navegador.

## Pendências
- **P-09** (Renato, aparelho real): abrir "Acompanhamento D1–D8" no Galaxy Tab (paisagem e retrato) e no Dell (notebook e tablet), tocar num cartão, filtrar "Com impedimento", "Atualizar agora". Visão executiva: os 8 cartões cabem no Galaxy Tab deitado e no Dell notebook; alternar para "Detalhada" e voltar.
- **A-1** com o D7 (acima).
- Sinal do `solutions-tests` (D5) no Estúdio: precisa de leitura autenticada; hoje só na prévia.
