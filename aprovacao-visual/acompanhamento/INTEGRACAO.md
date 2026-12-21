# Integração do "Acompanhamento D1–D8" na SOL v15 — guia para o D7

Ramo do D6: `claude/d6-acompanhamento-devs` (base `main` bcf76d9 = SOL v15). Sem merge, sem implantação, sem banco.

## O que entra
1. A pasta `aprovacao-visual/acompanhamento/` inteira (só acrescenta; nenhum arquivo do D7 ou de outro desenvolvedor muda).
2. **1 linha** no `index.html`, logo depois da linha da comparação: `integracao/sol-v15-acompanhamento.patch` (+1/−0).

```
git apply aprovacao-visual/acompanhamento/integracao/sol-v15-acompanhamento.patch
```

A linha liga o item "Acompanhamento D1–D8" no menu de gestão, depois de "Desenvolvimento". Atributos opcionais:
| Atributo | Padrão | Para quê |
|---|---|---|
| `data-dias` | 30 | período lido da Central (cai para 7 se o servidor recusar) |
| `data-intervalo` | 60 | segundos entre leituras com a vista aberta e a aba visível |
| `data-repos` | `rf-sistemas/solutions-estudio` | repositórios públicos para o sinal dos ramos `claude/dN-*` (vazio desliga) |
| `data-registro` | — | URL de um JSON `[{id, apelido, papel, situacao}]` do Registro de Agentes, quando o D7 publicar |
| `data-rotulo` | Acompanhamento D1–D8 | texto do menu |

## O que o painel lê (só leitura, com a sessão do operador)
- `pts("/pts/v1/painel/central?dias=N")` e `pts("/pts/v1/painel/resumo")` (as mesmas da Central e da aba Agentes).
- `rest("aprovacoes_classe…")` e `rest("demandas…")`.
- `https://api.github.com/repos/<repo>/activity?activity_type=push` sem credencial.
- Nenhuma escrita. O quadro (iframe da mesma origem) recebe só os dados lidos; o token nunca sai do Estúdio (teste E-SOL-01).
- Modo demonstração: aviso, nenhum dado fictício, nenhuma leitura (E-SOL-03).

## Achado A-1 (D7, independente desta entrega)
No `main` atual (bcf76d9), com tela de 761 px ou mais e os painéis ligados, **qualquer tela de gestão** ("Painel geral", "Desenvolvimento", "Equipe"…) fica com largura 0: o menu ocupa a tela inteira. Causa: `paineis/estudio-paineis.js`, `visiveis()` só conta a conversa (`.chatcol`) como área central; nas telas de gestão não há `.chatcol`, e `calcular()` cai em "só o menu à vista" (`lado = total`). Telas: `saidas/achado-gestao-v15.png` × `saidas/achado-gestao-corrigido.png`; teste E-SOL-00.

Proposta (arquivo do D7, decisão do D7): `integracao/proposta-d7-gestao-largura.patch`, 1 linha: nas telas sem `.chatcol`, `#conteudo > .vista` conta como área central. Com ela, `testes/paineis` e `testes/modos` do D7 continuam passando (ensaio). Sem ela, o acompanhamento funciona no tablet em retrato e abaixo de 761 px, mas some no notebook, como as demais telas de gestão.

## Ensaio
```
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v15-acompanhamento.sh   # BASE padrão origin/main
```
Num `main` de laboratório: confere que a entrega só acrescenta a pasta, aplica o patch (+1/−0), confere a convivência com as candidatas do D6 ainda não integradas (etapa 8 `sol-v15-demandas.patch` e ressalvas `sol-v15-ressalvas-e7.patch`), roda os testes do acompanhamento, as suítes `paineis` e `modos` do D7 (com o patch e com a proposta A-1) e a reversão. Saída em `saidas/ensaio-sol-v15.txt`.

## Reversão
`git apply -R aprovacao-visual/acompanhamento/integracao/sol-v15-acompanhamento.patch` (ou tirar a linha). Nada fica no banco nem no navegador.

## Pendências
- **P-09** (Renato, aparelho real): abrir "Acompanhamento D1–D8" no Galaxy Tab (paisagem e retrato) e no Dell (notebook e tablet), tocar num cartão, filtrar "Com impedimento", "Atualizar agora". Conferir se a especialidade escrita para D4, D6 e D8 está certa (texto de apoio, sem cadastro no registro).
- **A-1** com o D7 (acima).
- Sinal do `solutions-tests` (D5) no Estúdio: precisa de leitura autenticada; hoje só na prévia.
