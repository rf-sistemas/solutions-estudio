# SOL20-BOTAO-01 · Acionamento automático de D4 a D8 (laboratório)

Proposta do D4. Nada aqui foi aplicado, implantado ou ativado. Base: `f54473b`. Só a pasta `acionamento-d4/` é nova.

## Como rodar (raiz do repositório)

```
bash acionamento-d4/testes/rodar.sh            # 29 testes; aceita filtro, ex.: AC-17
bash acionamento-d4/testes/mutacoes.sh         # 36 defeitos plantados + 1 controle; SO='M13|M18' filtra
bash acionamento-d4/demonstracao/rodar.sh      # refaz gravacao.json e index.html
```

Fila com demandas canceladas (26/12/2026): `CORRECAO-FILA.md`.

Precisa de Node 22, PostgreSQL 16 e dos ramos `claude/d7-entrega5`, `claude/d1-maestro-piloto` e
`claude/d1-mcp-v18` já buscados do solutions-estudio. `PORTA` separa execuções paralelas.
O banco é descartável e as chaves são geradas na hora.

## O que foi reaproveitado, por SHA e sem cópia para o ramo

| Peça | Origem |
|---|---|
| Registro de agentes | D7 `6e2cadf` |
| Distribuidor | D1 `040253f` |
| Emissão e assinatura de ordens | D1 `7c96183` |
| Central v5.10, JANELA/2, `emitir_unico` | base deste ramo |

## Desenho

1. `demanda` entra na fila; o despachante toma a vez exclusiva e distribui por especialidade, permissão e horário.
2. A ordem é assinada e emitida uma vez; os gatilhos barram acionamento repetido por qualquer rota.
3. A sessão recebe a ordem e vira dona dela. Outra sessão recebe 409.
4. `sinal` grava progresso e ponto de retomada, com prazo de 30 minutos.
5. Sem sinal, `vigiar` libera uma retomada da MESMA ordem. A sessão antiga perde o direito. Na segunda queda, impedimento.
6. `concluir` só vale para a sessão dona, com entrega dentro do alcance do agente.

"Uma execução por ordem" quer dizer uma execução VÁLIDA por vez e uma conclusão. Na recuperação há segundo acionamento,
mas a sessão anterior não consegue mais gravar na Central. Isso não desfaz o que ela já tenha enviado ao GitHub.

A janela individual fica dentro da JANELA/2 assinada. Ela barra novos inícios; o que já começou pode terminar.
Sem `config.d4_acionamento` ligada, nada é acionado.

## Situação real e hipóteses do laboratório

- No Registro do D7 (`6e2cadf`), D4 a D8 estão propostos, bloqueados e sem canal: 0 ordens e 0 acionamentos.
- O Registro não tem horário individual nem especialidade. Horários, tetos, especialidades e os tipos de ordem de
  D4, D5, D6 e D8 usados no laboratório são hipóteses.
- Sessões, rotinas e canal são simulados em 127.0.0.1.

## O que falta, e de quem depende

- Renato: ativar agentes, definir horários e tipos de ordem, criar canais e credenciais, aplicar o SQL.
- D1: avaliar `proposta-d1/barreiras-d4-d8.patch` (sobre `7c96183`; 5 arquivos). Hoje o código do D1 barra D4 a D8.
  Só o trecho de `ordens-core` foi exercitado; os outros quatro arquivos não passaram por checagem de tipos.
- D1 e D7: a regra E-6 exige ramo `entrega/<ordem>`, mas o Registro só dá `claude/dN-*`. O laboratório aceita ramo do
  alcance do agente terminado no código da ordem.
- D7: incluir horário individual e especialidade no Registro.
- D3: entregas de código abrem auditoria, e o D3 está bloqueado na Central.

## SQL

`sql/d4_acionamento.sql` aplica; `sql/d4_acionamento_volta.sql` desfaz e se recusa se houver execução em curso.
