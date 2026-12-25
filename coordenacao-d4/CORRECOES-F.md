# Correções F-1 a F-6 do parecer conjunto do D3 (solutions-tests 0f007b9)

Ramo isolado `claude/d4-consolidado-main` = `7935869` + main `9c1c9fe` + estas correções. Laboratório: nada foi aplicado no HML, nem mesclado no main.

| Item | O que mudou | Prova |
|---|---|---|
| **F-1** roteiro | [ORDEM-HML.txt](ORDEM-HML.txt) lista os 15 passos a partir do HML de hoje, cada um com a sua volta. `sql/conferir-antes.sql` (só leitura) diz o que falta | `testes/roteiro.sh` executa o próprio arquivo sobre a mesma Central que o D3 leu no HML: ROT-01 a ROT-12 |
| **F-2** autorizações na volta | A volta não apaga mais: as oito tabelas saem, as mesmas, para o esquema `d4_guarda`, ainda só de inserção. Reaplicar as traz de volta | GUA-01 a GUA-19; a custódia fecha íntegra depois de voltar e reaplicar |
| **F-3** volta incompleta | `proposta-d1/pts_hml_joana_d4_d8_volta.sql` é nova; as voltas da janela e da passkey entraram no roteiro | ROT-07 e ROT-08: a volta inteira devolve o ponto de partida, idêntico |
| **F-4** histórico | Cinco operações cresciam, não só `autorizadas` (abaixo) | CO-47, CO-48, defeitos F4a a F4g; JF-14 do D3 passa |
| **F-5** teste R2 | A troca do dígito agora sempre muda o hash | 0 de 256 prefixos sem efeito (antes, 1) |
| **F-6** main | Quatro conflitos, resolvidos como o D3 validou: `custodia/conferir.mjs` deste ramo; `index.html`, `homologacao.html` e `docs/acionamento/dev1-rotina.md` do main | Todas as suítes repetidas na junção |

## F-2: como a guarda funciona

- Vai para `d4_guarda`: propostas, assinaturas, suspensões, itens, ordens, custos, avisos, motivos e a fila das propostas. Só o administrador do banco alcança.
- Os gatilhos vão junto: apagar ou mudar assinatura continua recusado dentro da guarda.
- `d4_coordenacao.sql` devolve tudo antes de qualquer outra coisa e entra **desligado**. Se houver tabelas nos dois lugares, nada é aplicado.
- Enquanto a coordenação estiver fora, a custódia não lê a guarda. Ela volta a conferir as autorizações quando a coordenação é reaplicada.
- **Não apagar `d4_guarda`.** Quem administra o banco pode apagar o esquema inteiro; esse limite é o mesmo do LM-02.
- Com proposta em vigor, a volta para na coordenação. Suspenda antes de começar. Se já parou, retome do passo recusado: as voltas do D1 não aceitam repetição.

## F-4: medida

Uma rodada, canal segregado, com ciclos completos já vencidos no histórico:

| Histórico | Antes | Depois |
|---|---|---|
| vazio | 0,8 s | 0,8 s |
| 16 ciclos | 1,6 s | 1,1 s |
| 16 ciclos e 8 propostas vencidas sem execução | 2,4 s | 1,0 s |
| os mesmos 24, parados há 31 dias | 2,3 s | 0,9 s |

O tempo varia cerca de 10% de uma medida para outra. Dentro dos 30 dias ainda há um custo pequeno por conversa, de 5 a 8 ms.

- `autorizadas` e `presas`: proposta vencida é recusada pela data, antes da conta da passkey. Quem não venceu continua passando por ela.
- `estados`, `comunicar` e `conclusoes`: só olham proposta em vigor ou com algum andamento nos últimos 30 dias. Um parecer que chegue depois disso conta como andamento e traz a proposta de volta (CO-48).
- **Resta:** a tela de uma conversa ainda confere cada proposta dela, cerca de 35 ms por proposta. Não afeta a rodada.
- **Resta:** aviso que espera há mais de 30 dias, porque há mensagem do Renato sem resposta, só sai com um andamento novo.

## Testes do D3 que mudam de sentido

No `reversao.sh` do D3, REV-F e REV-I reprovam por procurarem as tabelas só em `pts_hml`: REV-I espera `pts_hml.d4_co_assinaturas`, e REV-F estranha a guarda. Os dois não podem passar juntos com a tabela em `pts_hml`. GUA-05 e GUA-07 cobram o mesmo, olhando `d4_guarda`. REV-K, que reprovava, passa.

## Para o D1 confirmar

1. A junção com o main: `git diff 7935869 HEAD -- custodia` não mostra mudança nos arquivos dele que já aprovou.
2. O aceite de D4 a D8 como executores, com a volta nova: `proposta-d1/pts_hml_joana_d4_d8.sql` e `_volta.sql`.

## Resultados nesta versão

| Suíte | Resultado |
|---|---|
| Coordenação e limites | 48/48 e 8/8 |
| Defeitos plantados da coordenação | 108/108 |
| `testes/roteiro.sh` | 32/32 |
| Decisão segura | 102/102, portão 11/11, PTS e disputas 8/8, reversão completa |
| Acionamento | 29/29 |
| D1 | passkey 11/11, janela 6/6, atos 7/7, fechamento 4/4, coordenação 5/5, portão 11/11, R 6/6, volta conjunta idêntica |
| D3, testes novos do parecer (JF) | 14/14 (eram 13) |
| D3, anteriores | 21/21; 21/22 e 21/24, com as quatro falhas já declaradas |
| D3, `reversao.sh` | só REV-F e REV-I, explicadas acima |

Não repetidos: os defeitos plantados da decisão segura (159) e do acionamento (36) e a regressão do canal; o código deles não mudou.

Saídas em `evidencias/correcoes-f.txt`.
