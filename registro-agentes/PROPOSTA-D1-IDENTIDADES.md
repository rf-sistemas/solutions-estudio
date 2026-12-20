# Proposta técnica: separação das permissões do D1 por identidade (R-2; DEV102 etapa 2, entrega 3, item 6)

**Situação: PROPOSTA.** O cadastro vigente (`agentes/dev1-claude.json`) **não mudou**. A versão separada está em `propostas/dev1-claude.separado.json`, fora de `agentes/`: o validador e a M1 não a leem como cadastro. Nenhuma permissão, rotina ou chave foi alterada.

## Problema
O D1 tem duas identidades que trabalham de formas diferentes:

| Identidade | Quem é | O que faz hoje |
|---|---|---|
| `dev1-rotina` (ativa, ponte v2) | a rotina agendada | ordens pela ponte (`ponte-agentes`), entrega em `entrega/ord-*` (instruções fixas `docs/acionamento/dev1-rotina.md`) |
| `dev1-claude` (não declarada) | as sessões interativas do D1 | ramos `claude/d1-*` no `solutions-estudio` (como 8eb7f9b, PRs #4 e #5) **e** no `solutions-tests` (`claude/d1-canal-direto`, b140e89) |

O registro atual dá a **soma** das duas ao agente: `entrega/ord-*` + `claude/d1-*` + `ponte-agentes`, sem dizer quem usa o quê. Isso tem três efeitos:
- a rotina parece autorizada a gravar em `claude/d1-*`;
- a sessão interativa parece autorizada a usar a ponte;
- o `solutions-tests` aparece só como **negado**, porque a rotina foi recusada lá (nota 363), embora a sessão interativa grave nele.

## Proposta
1. **Campo novo, opcional e compatível**: `alcance[].identidades` e `alcance_negado[].identidades`. Uma entrada sem o campo vale para todas as identidades vivas, então os cadastros atuais não mudam.
   - O mesmo repositório pode repetir, desde que as identidades sejam disjuntas.
   - Repetir para a mesma identidade é recusado, e também ter alcance e negado para a mesma identidade.
2. **D1 separado** (`propostas/dev1-claude.separado.json`, com evento `alcance` no histórico):

| Identidade | Repositório | Escrita | Canal | Negado |
|---|---|---|---|---|
| `dev1-rotina` | `solutions-estudio` | `entrega/ord-*` | `ponte-agentes` (ponte v2) | `solutions-tests` (prova: nota 363) |
| `dev1-claude` | `solutions-estudio` | `claude/d1-*` | — | — |
| `dev1-claude` | `solutions-tests` | `claude/d1-*` | — | — |

3. **O roteamento não muda.** O `ALCANCE` do roteamento serve para mandar ordem à **rotina**, então o gerador só usa as entradas das identidades que têm canal. A saída continua igual à do D1 em 8eb7f9b: `alcanca: [solutions-estudio]`, `nao_alcanca: [solutions-tests]`. Ver o teste E3-14.
4. **Novo gerador** `gerarAlcancePorIdentidade(agente)`: devolve, por identidade, os repositórios e os ramos. É a entrada que as camadas do GitHub vão consumir:
   - a M1 confere quem gravou onde (G3, assinatura de commit);
   - os rulesets e a instalação de cada app usam o mesmo mapa (G4).

## Como vira isolamento efetivo (ligação com o ISOLAMENTO-GITHUB.md)
| Etapa | O que a separação ganha | Depende de |
|---|---|---|
| Hoje (G0) | O registro diz quem pode o quê, e a M1 aponta divergências | só aprovar a proposta |
| G3 | Dois pares de commit (`d1-rotina-commit`, `d1-claude-commit`). A M1 alerta commit de `entrega/ord-*` sem a assinatura da rotina, e de `claude/d1-*` sem a assinatura da sessão | credencial nova (Renato) |
| G4 | O app da rotina do D1 fica instalado só no `solutions-estudio`, com bypass em `entrega/ord-*`. A sessão interativa segue pela integração do Claude, só com `claude/d1-*` | apps, Team nos privados, prova de viabilidade |

Esta proposta é compatível com a segregação recomendada pelo D3 no parecer T2-7 (§3):
- **S-1**: rotina do D1 sem `maestro-canal` e sem as chaves do D3. O registro já recusa o `maestro-executor` para qualquer agente.
- **S-2**: escrita só em `claude/d1-*`.
- **S-3**: o D3 só aceita código por SHA pinado.

O **S-5** (testemunhos do D3 num repositório só do D3) continua necessário: a sessão interativa do D1 segue alcançando o `solutions-tests` até o G4.

## Testes e contraprova
- E3-13: a proposta valida no lugar do D1 atual, o histórico só cresce e o conjunto continua coerente.
- E3-14: a rotina fica só com `entrega/ord-*` e a ponte; a sessão interativa fica só com `claude/d1-*`; o roteamento não muda.
- E3-15: identidade inexistente, repetição para a mesma identidade e alcance × negado são recusados.
- Contraprova: C43, C44, C45 e C50.

## Para adotar (decisão do Renato)
1. Aprovar a proposta.
2. O D7 copia o arquivo para `agentes/dev1-claude.json`, com o evento `alcance` datado do dia, em ramo próprio, sem merge.
3. O D1 declara a identidade `dev1-claude` na ponte, que hoje está "não declarada". Isso é trabalho do D1, não do D7.
4. As instruções da rotina do D1 já dizem "só `entrega/<ordem>`". Não há mudança de rotina.
