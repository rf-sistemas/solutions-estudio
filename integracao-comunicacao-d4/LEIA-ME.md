# Integração final da comunicação Solutions ⇄ Joana (D4, 25/12/2026)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado, e nada gerou despesa. O HML não foi consultado.

As quatro peças funcionam juntas, **com dois ajustes pequenos** desta pasta. As peças aprovadas não foram alteradas: são lidas do git pelo commit.

| Peça | Commit | Dono |
|---|---|---|
| Comunicação contínua | `f7c38a9` | D4 |
| Resposta vinculada (mcp-estudio v28) | `167d0592` | D1 |
| Coordenação corrigida (com P-1 `96d00c1`, ritmo `ad4908c`, conjunto `2b9e43f`) | `3e2fb8c` | D4 |
| Despertar v0.3.1 | `22f6d1d` | D1 |

Não há conflito de arquivos entre elas, e a ordem de instalação entre comunicação e coordenação não muda o banco (V-01).

## Defeitos que só aparecem com as peças juntas

| | O que acontecia | Ajuste | Prova |
|---|---|---|---|
| **IC-1** | O parecer CORRIGIR do D3 era anunciado à Joana como se fosse mensagem do solicitante, além do aviso normal do D1 | A comunicação contínua avisa só o que o solicitante escreveu | IC-09 |
| **IC-2** | A Joana, ao saber de uma entrega, escrevia uma mensagem "avulsa" e isso **encerrava sem resposta** a pergunta do Renato que ainda esperava | A avulsa é recusada enquanto houver pergunta aberta e informa os números para responder uma a uma | IC-10, IC-18 |
| **IC-3** | O Renato escrevia no instante em que a coordenação publicava um aviso: impasse no banco, e a tela podia receber erro 503 | A coordenação usa a mesma trava, na mesma ordem, que a mensagem que chega | IC-13, IC-17 |

- `sql/ajuste_comunicacao.sql` corrige IC-1 e IC-2. Muda `prova_eventos_canal` e um trecho de `estudio_joana('responder')`, ambos do D4.
- `sql/ajuste_coordenacao.sql` corrige IC-3. Muda uma linha de `pts_d4_coordenacao`, do D4.
- O IC-2 já existe no canal v5.5 sem as outras peças; a v28 é que dá à Joana o parâmetro `avulsa`. A regra nova é a que a própria ferramenta descreve.

## O que foi comprovado

| Pedido da ordem | Casos |
|---|---|
| Mensagens | IC-01, 02, 09, 14, 16 |
| Respostas individuais | IC-01 a 05, 08, 10, 16 |
| Recuperação de falhas | IC-03 a 07, 11, 12, 19 (o banco é derrubado de verdade no meio) |
| Retomada sem duplicidade | IC-04, 05, 11 a 13, 15, 19, 20 |

Resultado: **20/20 casos**, **10/10 verificações de instalação e volta**, **11/11 defeitos plantados pegos**. Sem os ajustes falham IC-09, 10, 13, 17 e 18.
As suítes de cada peça não foram repetidas, como a ordem pede. Saída em `evidencias/saida-testes.txt`.

**Reais:** todo o SQL, o núcleo da borda de eventos, a Edge v28 inteira em Deno, a rota da tela e o coordenador.
**Simulados:** ChatGPT, pg_net, Supabase (login, REST e registro de uso), agentes, D3 e a passagem do tempo.

Rodar: `DENO=caminho bash integracao-comunicacao-d4/testes/rodar.sh` (cerca de 4 min).

## Sequência de aplicação (só com auditoria do D3 e autorização do Renato)

1. v0.3.1 do D1, com a conferência dele.
2. `comunicacao-continua-d4/sql/canal_continuo.sql` (instala desligado) e, em seguida, `sql/ajuste_comunicacao.sql`.
3. P-1 → ritmo → conjunto → coordenação, por `coordenacao-d4/CONJUNTO-D1.md`; em seguida, `sql/ajuste_coordenacao.sql`.
4. Edge mcp-estudio v28, com os pré-requisitos do D1 (`resposta-vinculada/LEIA-ME.md`).
5. Ligar uma peça por vez: `ligar.sql` do ritmo, a coordenação e, por último, `comunicacao-continua-d4/sql/ligar.sql`.

Os blocos 2 e 3 podem trocar de lugar. **Reaplicar `d4_coordenacao.sql` ou `d4_joana_estudio.sql` desfaz o ajuste correspondente:** aplicar o ajuste de novo depois (V-10).

## Volta (testada, inclusive com conversa em andamento: IC-20)

Parar na hora, sem desinstalar: `select public.prova_eventos_canal('desligar');`. O v0.2 assume os avisos.

| Passo | Arquivo | O que fica |
|---|---|---|
| 1 | `sql/ajuste_coordenacao_volta.sql` e `sql/ajuste_comunicacao_volta.sql` | As peças aprovadas, idênticas (V-02) |
| 2 | `comunicacao-continua-d4/sql/canal_continuo_volta.sql` | O conjunto sem a comunicação contínua (V-03) |
| 3 | volta do v0.3.1 (D1) | V-04 |
| 4 | volta da coordenação, parando antes do S20; `desligar.sql` e as voltas do D1 | O HML de hoje, idêntico (V-05) |

Cada linha pode ser o ponto de parada. Mensagens, respostas e avisos já gravados ficam. A Edge v28 volta pela entrada da v26 ou da v27, com a ressalva do D1: essas versões não respondem sobre o canal v5.5.

## Limites

- Falta medir no HML se o ChatGPT renova sozinho a assinatura (no máximo 24 h) com o Renato desconectado. Se não renovar, as mensagens esperam na caixa e saem na volta.
- Resposta **sem** `responde_a` segue a regra antiga: encerra tudo o que chegou até ela. Para resposta individual, a Joana precisa usar o número que vem no aviso.
- Se o aviso for entregue e a confirmação da entrega se perder, o ChatGPT recebe o mesmo aviso de novo, com o mesmo identificador; a resposta continua única (IC-05).
- O HML é PostgreSQL 17 segundo o D7; aqui foi o 16. O estado do HML usado é o relatado pelo D1.
