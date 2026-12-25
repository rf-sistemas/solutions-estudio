# Validade das ordens novas até 2 h depois do fim da janela (D1, sobre a v29 2229d99)

LABORATÓRIO. Nada aplicado, implantado ou publicado. Sem mudança de permissões e sem despesas. A v29 fica intacta (a v30 é gerada a partir dela).

## O que muda
1. **Edge v30** (`protocolo/joana-integral/v18/mcp-estudio-v30/`), gerada por `implantacao/gerar-v30.mjs` (trocas exatas na v29; `limite.ts` igual ao da v29).
   - Com janela aberta para o agente: validade = **fim da janela + 2 h** (antes: = fim).
   - Teto: nunca passa da `validade_max_horas` da delegação vigente (hoje 48 h na `main`; janela ≤ 24 h → no máximo 26 h). Delegação menor → a validade para nela (VP-02).
   - Sem janela: igual à v29 (`validade_horas`, padrão 24 h).
2. **SQL** `sql/validade.sql` (aditivo: 1 função + 1 gatilho em `ordem_atividade`). Hoje a Central **aceita fase de agente com a ordem já vencida** (nada confere `expira_em` na fase: VP-03/VP-04 "antes").
   Com o SQL, fase de agente depois do vencimento é recusada com `central: ordem vencida …` e nada é gravado. Fases da Central (retomada, impedimento por central) seguem.
3. **Janela continua exigida para acionar.** Isso já está no banco (`_central_saldo`; `janela_fechar` desliga o canal). Nada aqui toca nisso.

## Provas (evidencias/suite.txt) — Edge inteira em Deno contra a Central real, bancada da v29
| Caso | Antes (v29) | Depois (v30 + SQL) |
|---|---|---|
| VP-01 emissão com janela | vence no fim | vence no fim + 120 min; confere com a delegação (48 h); 1 acionamento |
| VP-02 delegação de 5 h, janela de 4 h | 4 h | 5 h (teto da delegação), confere |
| VP-03 janela fechada, conclusão 1 h depois do fim | aceita, mas a ordem já estava vencida | aceita, dentro da validade |
| VP-04 2 h 01 min depois do fim | conclusão vencida aceita | conclusão, execução e impedimento recusados; nada gravado; fase da Central segue |
| VP-05 janela fechada, ordem ainda válida | retomada e ordem nova não acionam | igual: não acionam |
| VP-06 emissão com 10 min de janela | impedida (validade insuficiente) | acionada, 2 h 10 min para concluir |

Regressão: suíte OI da v29 (15) rodando a v30 com o SQL: **15/15**. VP: 6/6 antes e 6/6 depois. Mutações: **5/5** pegas (`evidencias/mutacoes.txt`).

## Pontos para a auditoria
- **VP-06 muda comportamento:** a emissão perto do fim da janela, que hoje vira impedimento por "validade insuficiente", passa a ser acionada (a janela ainda está aberta).
- Uma ordem pendente e ainda válida pode ser reacionada se **outra janela** abrir dentro das 2 h (regra que já existe em `pts_central_janela`, linha `reacionar = true … expira_em > now()`).
- O teto lê a delegação do mesmo arquivo que confere a ordem logo depois; se a delegação for inválida, a conferência recusa como hoje.

## Instalar (quando autorizado) e voltar
Ordem: `sql/validade.sql` → Edge v30. Volta: Edge v29 (2229d99 / código 5a8cf35) → `sql/validade_volta.sql` (tira o gatilho e a função; banco idêntico ao de antes, provado pela foto do esquema).
Reinstalar por cima é recusado (PARAR).

## Reproduzir
`bash validade-pos-janela/testes/rodar.sh` (Node 22, PG16, deno) · `bash validade-pos-janela/testes/mutacoes.sh`
