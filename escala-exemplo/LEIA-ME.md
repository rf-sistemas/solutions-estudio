# Módulo de escala de exemplo
ORD-20261229-YZ6EWFLE · TSK-20261229-H0CBM8 · missão MIS-20261229-E8B26A. **LABORATÓRIO: nada publicado, implantado, mesclado ou gasto.**

## Premissa a confirmar
O pedido diz só "módulo de escala de exemplo". Foi entendido como **escala de trabalho** (quem trabalha em cada dia e turno), com pessoas fictícias. Se a ideia era outra, o módulo sai inteiro apagando esta pasta: nada fora dela mudou.

## O que faz
| Função (`escala.mjs`) | Resultado |
|---|---|
| `gerar(config)` | monta a escala, dividindo as horas; a mesma entrada dá sempre a mesma saída |
| `conferir(config, escala)` | refaz as contas e lista cada regra quebrada, também em escala editada à mão |
| `trocar(config, escala, { data, turno, sai, entra })` | devolve a escala com a troca, ou recusa com o motivo; a original não muda |

Não usa rede, banco, relógio, sorteio nem dependência, e não grava nada. A configuração está em `exemplo.json`.

## Regras
- **Descanso** mínimo entre o fim de um turno e o começo do outro (padrão: 11 h).
- **Horas** máximas em 7 dias corridos, contadas no dia em que o turno começa (padrão: 48 h).
- **Ausência** vale para todo dia que o turno toca: quem falta no dia 6 não faz a noite do dia 5.
- **Falta gente:** a vaga fica aberta, aparece em `faltas` e `completa` vira `false`. Nenhuma regra é quebrada para preencher.

Os padrões são valores de exemplo, não orientação trabalhista.

## Usar e testar
Na raiz do repositório, com Node 22:
```
node escala-exemplo/cli.mjs gerar escala-exemplo/exemplo.json > escala.json
node escala-exemplo/cli.mjs conferir escala-exemplo/exemplo.json escala.json
bash escala-exemplo/testes/rodar.sh
```
Código de saída: 0 certo e completo · 1 regra quebrada · 2 entrada inválida · 3 certo, mas com vaga aberta.

São 13 testes (um deles com 400 configurações variadas) e 13 defeitos plantados. Resultado em `evidencias/rodar.txt`.

## Limites conhecidos
- `gerar` preenche turno a turno e não volta atrás. Vaga aberta quer dizer que ninguém cabia **naquela montagem**; outra distribuição poderia preenchê-la.
- Cada período começa do zero: não considera os turnos do período anterior.
- Horário local sem fuso nem horário de verão.
- Não tem tela, banco, feriados, funções diferentes por pessoa nem preferências.
