# Roteiro de reversão da retomada automática

Nada está instalado hoje. Este roteiro vale para quando houver ordem do Renato para instalar e ligar. Cada passo é independente e pode parar nele. Provado em IR-08 a IR-11 e IR-17.

**O que continua funcionando em qualquer passo:** ordens, janelas, a rodada do D4, o retorno nativo do D1 e os eventos de desenvolvedor da Joana. A retomada não emite nem aciona, então desligá-la não interrompe trabalho em curso (FI-10).

| Passo | Quando usar | Comando | Conferir |
|---|---|---|---|
| 1. Desligar | aviso indevido, repetido ou qualquer dúvida | `sql/retomada_desligar.sql` | consulta A devolve `0` e nulo |
| 2. Remover do banco | desistir da peça ou trocar de versão | `sql/retomada_volta.sql` (recusa se o passo 1 não foi feito) | consulta B devolve `f` |
| 3. Voltar a borda | opcional; sem o ciclo, o evento publicado não dispara | D1 republica `mcp-eventos-prova` com o núcleo anterior | a Joana não lista mais `solutions.estudio.retomada` |
| 4. Assinatura | opcional, junto com o 3 | a Joana cancela a assinatura do evento | consulta C devolve `0` |

```sql
-- A: agenda e interruptor
select (select count(*) from cron.job where jobname = 'd8-retomada'), pts_hml.cfg('d8_retomada');
-- B: o esquema ainda existe?
select to_regnamespace('retomada_d8') is not null;
-- C: assinaturas vivas do evento
select count(*) from prova_eventos.assinaturas where nome = 'solutions.estudio.retomada' and cancelada_em is null;
```

- **O que fica de propósito:** as linhas de `prova_eventos.envios` já feitas, que são histórico do canal.
- **Antes de instalar:** guardar `select md5(string_agg(chave || valor, ',' order by chave)) from pts_hml.config` e a lista de `cron.job`. Depois do passo 2 os dois têm de ser iguais, descontado o que outros mudaram no intervalo.
- **Só reduzir avisos, sem desligar:** `d8_retomada.prazos` (`entre`, `parada`) muda na hora, sem reinstalar.
- **Índice proposto ao D4** (`proposta-d4/fila_200.sql`), se ele o aplicar: `drop index pts_hml.ordens_fila_chave`. Não depende desta peça, nem ela dele.
