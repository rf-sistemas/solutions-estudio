# Conjunto da comunicação (39df072) × C-8 instalado (04cb4fb)

D7, 25/12/2026. **Só laboratório: nada foi aplicado no HML, e nenhum arquivo de D1, D4 ou D8 foi alterado.** Precisa de auditoria do D3.

**Resultado:** instalar o conjunto preserva o C-8. A volta do roteiro **para no passo 15**, porque tenta apagar uma função que também é do C-8. Com a volta do passo 15 desta pasta, os 19 passos voltam e o C-8 fica igual e desligado.

## Causa
- `pts_hml.d1_fato_estado` é criada pelo C-8 e também pelo passo 15 (`d1_custodia_estados.sql`). O texto é o mesmo, então instalar não muda nada.
- A volta do passo 15 termina apagando essa função. A `c8_ler`, do C-8, depende dela, e o PostgreSQL recusa. É a proteção A-5, feita de propósito.
- A bancada do D4 não tinha o C-8 instalado. Por isso o teste C-05 de lá passou.
- O roteiro de saída que já existia no C-8 resolve a recusa removendo o C-8, o que aqui não serve.

## O que há aqui
| Arquivo | Para quê |
|---|---|
| `ROTEIRO-VOLTA.txt` | A volta segura, passo a passo, e o que fazer se a original já tiver sido recusada |
| `sql/d1_custodia_estados_volta_c8.sql` | A volta do passo 15. Igual à original, menos a última linha: com o C-8 presente, a função fica |
| `sql/conferir_c8.sql` | Só leitura: o C-8 está inteiro e desligado? |
| `testes/rodar.sh` | 25 verificações, cerca de 1 minuto. Saída em `evidencias/saida-pg17.txt` |

## O que foi provado, em PostgreSQL 17.12
- As quatro funções do C-8, `registrar_evento`, `motor_ciclo` e `transicao_ok` do laboratório têm a mesma definição lida no HML em 25/12.
- O C-8 foi conferido depois de cada passo, na ida e na volta: definição, dono, permissões, dependências, chaves e resposta 409 (desligado).
- A volta também passa com propostas gravadas: elas ficam em `d4_guarda` e retornam ao reinstalar.
- Sem o C-8, a volta proposta dá o mesmo resultado da original.

## Diferença que sobra
Depois da volta, `transicao_ok` fica com os comentários que o HML não tem hoje. Quem a reescreve é a volta do passo 08. A regra é a mesma, e a conferência do C-8 aceita os dois textos.

## Limites
Agenda, cofre, chave da passkey e dados são fictícios. O S20 usado é o relatado para o HML. O conjunto foi voltado desligado. Se o `39df072` ou o C-8 mudar, é preciso refazer.
