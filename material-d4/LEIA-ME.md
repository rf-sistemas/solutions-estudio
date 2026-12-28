# Transferência de materiais e pareceres (MATERIAL/1)

Ordem do Renato, 27/12/2026. **Laboratório.** Nada foi instalado no HML. O pacote nasce desligado, não usa credencial nova e não tem custo.

## O que acontecia
O D3 concluía a auditoria e, um segundo depois, o banco emitia a correção e abria a sessão do D1. O parecer ficava num repositório que a rotina do D1 não abre. O texto da ordem levava só o resumo da conclusão, cortado em 1.200 caracteres e com caminhos longos apagados. Ninguém conferia nada antes. O D1 gastava a sessão para descobrir que faltava material (ORD-20261227-YEB1XTEH e ORD-20261227-7N61AYDE).

## O que muda
1. **O parecer viaja inteiro.** O D3 grava o texto nas notas da tarefa, em partes de até 4.000 caracteres. O banco e o executor remontam e só aceitam se o SHA-256 for o que o D3 assinou na conclusão. Nada é cortado em silêncio.
2. **1º portão, antes de emitir a correção** (`_ret_avaliar`). O parecer precisa estar inteiro, ser da ordem e do commit certos, listar os itens e ter as dependências resolvidas. Se faltar algo, o ciclo fica em `material_incompleto`, com o motivo. Não há ordem nem sessão. Quando o material chega, a correção sai sozinha, uma vez.
3. **2º portão, antes de gravar qualquer ordem** (gatilho `material_guarda`), por qualquer via. Também vale para reabrir ordem impedida. Confere o que o texto declara (`EXIGE:`) ou cita: parecer, mensagens e repositórios fora do alcance do agente.
4. **A ordem diz** quantos itens há e onde está o parecer inteiro. O executor responde item a item.

As guardas de antes não mudaram e são avaliadas primeiro: duplicidade, tarefa ocupada, veto do titular, janela, limite e projeto.

## Linhas que quem emite pode usar no texto da ordem
| Linha | Efeito |
|---|---|
| `EXIGE: mensagem:520, acesso:hml, repo:dono/nome, documento:<sha256>` | só sai se cada item estiver ao alcance ou anexado |
| `NÃO EXIGE: repo:dono/nome (motivo)` | a citação é só histórico |
| `MATERIAL: dispensado — motivo` | só vale em ordem assinada pelo Renato |

## Ferramenta (`ferramenta/material.mjs`)
- `partir`: usada pelo D3, ou pela Joana com `--marca Joana --ref mensagem-520`. Prepara as notas e recusa parecer com item fora da lista ou dependência não declarada.
- `montar`: usada pelo executor. Refaz os documentos **fora** do repositório, porque este é público e o parecer é privado.

## Instalar, ligar e voltar (só com autorização do Renato)
1. Se a integração do D2 for instalada, ela vem **antes**. O instalador dela recusa o banco se este pacote já estiver lá. Nesse caso: volta deste, D2, e este de novo.
2. `psql -v ON_ERROR_STOP=1 -f sql/material.sql`: entra desligado. Para sozinho, sem mudar nada, se `_ret_avaliar` ou `_jd_precisa` não forem as conhecidas.
3. Aplicar `ROTINA-D3-PROPOSTA.md` na rotina do D3 e levar as rotinas do D1 e do D2 deste ramo para a `main`.
4. `psql -v modo=avisar -f sql/modo.sql`: nada é barrado; a ordem já sai dizendo o que falta. Observar algumas ordens.
5. `psql -v modo=exigir -f sql/modo.sql`: passa a barrar. **Não ligar antes do passo 3**: sem o D3 enviando o material, toda correção ficaria esperando.
6. Desligar na hora: `modo=desligado`. Volta completa: `sql/material_volta.sql`, que devolve o banco idêntico.

## Testes
Precisam de Node 22, PostgreSQL 16, histórico inteiro do git e `SOLUTIONS_TESTS=<clone de solutions-tests>`.
- `testes/rodar.sh`: 18 cenários, no banco como o HML e no banco com o D2.
- `node --test testes/ferramenta.test.mjs`: 6 cenários da ferramenta.
- `testes/regressao.sh`: suítes originais do D1, antes e depois.
- `testes/mutacoes.sh`: defeitos plantados.

Resultados em `evidencias/`, inclusive a passagem das regras pelas 189 ordens reais (`ordens-reais.md`).

## O que isto não faz
- Só confere o que foi **declarado ou citado**. Uma necessidade que ninguém escreveu (por exemplo, medir algo no HML) ainda pode virar impedimento.
- O alcance de cada agente é uma lista em `pts_hml.config` (`material`). Se o ambiente de uma rotina mudar, a lista precisa mudar junto.
- `fora` é conferido só pela ferramenta do D3, não pelo banco.
- Sem material por 72 h, o ciclo encerra e devolve a decisão ao Renato, como já fazia.
- Não foi provado no HML real, nem com sessões reais do D1 e do D3.
