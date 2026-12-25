# CENTRAL-LIMITES/1: limites da Central para o painel (D6 → D1, 25/12/2026)

**Proposta para o D1 fornecer. Nada foi instalado; nenhum arquivo do D1 foi alterado.** O painel já lê este formato e não tem valor de reserva: sem ele, não prevê acionamento.

## Onde
Um campo novo `limites`, no nível principal das duas leituras que já existem (nenhuma consulta a mais):
1. `GET /pts/v1/painel/central` (leitura completa);
2. `JOANA-OPERACIONAL/2` (`estado_operacional`), que continua `/2`: o campo é acréscimo. **A projeção fechada do `e8b99c1` descarta campo desconhecido: incluir `"limites"` em `CAMPOS`** (e o formato `CENTRAL-LIMITES/1` em `FORMATOS`).

## Formato
```json
{ "limites": {
  "v": "CENTRAL-LIMITES/1",
  "lido_em": "2027-01-10T15:08:00Z",
  "ciclo": { "periodo_s": 120, "acionamento_apos_s": 65 },
  "agentes": [
    { "agente": "dev1-claude",     "prazo_sessao_min": 20, "retomadas_max": 1, "validade_min_min": 25 },
    { "agente": "desenvolvedor-3", "prazo_sessao_min": 45, "retomadas_max": 1, "validade_min_min": 60 }
  ] } }
```

| Campo | Tipo e faixa | O que é | Onde está hoje no HML |
|---|---|---|---|
| `v` | texto | formato; outro valor = leitura indisponível | novo |
| `lido_em` | data ISO | hora da leitura no banco (`now()`) | novo |
| `agentes[].agente` | texto | id do canal | `canais.agente` |
| `agentes[].prazo_sessao_min` | inteiro, 1 a 1440 | minutos da última fase de acionamento até a retomada ou o impedimento | `central_prazo_sessao_min` + `central_prazo_agente` |
| `agentes[].retomadas_max` | inteiro, 0 a 9 | retomadas automáticas por rodada | escrito em `central_ciclo` (`reacionamentos < 1`) |
| `agentes[].validade_min_min` | inteiro, 0 a 1440 | validade que a ordem precisa ter **na hora do acionamento** | `central_validade_min_min`; no D3, também `d3_despertar.validade_min` |
| `ciclo.periodo_s` | inteiro, 1 a 86400 | de quanto em quanto tempo a Central procura prazo vencido; passagens alinhadas à hora cheia | cron `pts-hml-central` |
| `ciclo.acionamento_apos_s` | inteiro, 0 a 86400 | da retomada até o novo acionamento, com folga | cron `pts-hml-central-funcao` |

## Regras para o D1
- Mandar o valor **que a Central aplica**, por desenvolvedor, já com a exceção dele e lido da mesma configuração que a função de acionamento usa. Se houver mais de uma trava de validade, a maior.
- Não conseguiu ler um valor: mandar `null`. Nunca um número suposto.
- Valores em número, não em texto. Só leitura, sem dado de ordem, tarefa ou segredo.

Referência, conferida só com SELECT no HML em 25/12 (a implementação é do D1):
```sql
select jsonb_build_object('v','CENTRAL-LIMITES/1','lido_em',now(),
  'ciclo', jsonb_build_object('periodo_s',120,'acionamento_apos_s',65),   -- melhor numa configuração do D1, junto do cron
  'agentes', (select jsonb_agg(jsonb_build_object('agente', c.agente,
     'prazo_sessao_min', pts_hml._prazo_agente(c.agente,'prazo_sessao_min', coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20)),
     'retomadas_max', 1,
     'validade_min_min', greatest(coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25),
        case when c.agente = 'desenvolvedor-3' then coalesce((pts_hml.cfg('d3_despertar')->>'validade_min')::int, 60) end)) order by c.agente)
   from pts_hml.canais c));
```

## Leitura indisponível
| Situação | O que o painel mostra |
|---|---|
| `limites` ausente, outro formato, sem `lido_em`, ou com hora mais de 15 min à frente | 🟡 Aguardando, tempo de espera e tentativa atual; "novo acionamento não confirmado: a Central não informou …". Sem hora prevista, sem "de 2", sem anunciar acionamento nem impedimento |
| `lido_em` com mais de 15 min, **pelo relógio da tela**, mesmo com a página aberta e a Central em 503 (L-1 do D5) | o mesmo, com a linha "Limites" no cartão, no detalhe e no Resumo da Joana: "indisponíveis, desatualizados há mais de 15 min (última leitura …)". A hora da última leitura e o tempo de espera não mudam; o detalhe ou o Resumo aberto se atualiza sozinho, sem consulta nova |
| Falta ou é inválido um só valor | o mesmo, dizendo qual falta. Com o prazo em mãos, "se nada chegar até 12:20, a Central revê a ordem" |
| A ordem não tem data de validade (`expira_em` ausente ou `null`) | o mesmo: "a Central não informou a validade da ordem" |
| Desenvolvedor fora da lista | o mesmo, só para ele |
| As duas leituras trazem `limites` | vale a de `lido_em` mais novo, inteira; os valores das duas não se misturam |

Em todos esses casos continuam valendo: aviso depois de 5 min, "não acionar nem emitir outra", ordem vencida = a Central registrará o impedimento (V-1), decisão do Renato quando a Central desiste.

## O que segue no painel, por ser regra dele
Aviso sem recebimento (5 min, pedido da Joana), "esquecida?" (10 min depois da hora de a Central agir) e idade máxima da leitura (15 min).

## Limite
A previsão cobre validade, prazo e número de retomadas. Janela encerrada, teto e canal desligado também podem fazer a Central recusar, e não entram neste contrato.

Teste: `node --test operacional/teste-limites.cjs` (LM-01 a LM-08, LV-T3, FP-01 e FP-02).
