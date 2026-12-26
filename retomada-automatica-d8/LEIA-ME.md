# Evento de retomada automática (D8)

**Situação: laboratório. Nada foi instalado, publicado, ativado ou gasto.** Base: `d96edb6`. Tudo fica nesta pasta; nenhum arquivo de outro desenvolvedor mudou.

## Problema
A Joana só acorda por evento, e o fim do intervalo de um desenvolvedor não gerava nenhum. Em 26/12 a coordenação parou às 0h55 (Bahia): o próximo passo era do D3, liberado à 1h13. A janela fechou às 4h42 com quatro acionamentos sem uso.

## O que faz
Um ciclo de 1 minuto no banco lê a Central e, quando **todas** as condições valem, acorda a Joana uma vez com `solutions.estudio.retomada`, pelo canal que já existe (`prova_eventos.envios` → `mcp-eventos-prova` → ChatGPT, confirmação por `estudio_confirmar`).

| Condição | Como é medida |
|---|---|
| Trabalho pendente autorizado | (a) ordem pendente e válida que a Joana já assinou, dentro do escopo; ou (b) tarefa listada no escopo assinado da janela, em homologação, sem bloqueio, sem ordem viva e sem decisão do Renato em aberto. Escopo `*` não identifica trabalho |
| Agente livre | nenhuma ordem acionada, recebida ou em execução; canal ligado e credencial válida |
| Janela vigente | aberta, com mais de 10 min até o fim |
| Saldo disponível | `_central_saldo` (quantidade da janela, teto de 24 h, custo, bloqueio) e limite do canal |
| Intervalo liberado | intervalo cheio do canal (D1 10 min, D3 30 min), sem a dispensa por conclusão |

**Só acorda.** Não emite, retoma, cancela nem assina ordem; não muda janela, saldo, política ou tarefa. O evento leva códigos e texto fixo, nunca texto escrito por agente.

## Travas
- **Ordem duplicada:** ordem já existente vem em `ordens`, com a instrução de retomar a mesma; enquanto ela espera, nenhuma tarefa nova é sugerida àquele desenvolvedor. A Central continua recusando a segunda ordem igual (409).
- **Aviso repetido:** a mesma situação (janela, desenvolvedor, última ordem, última conclusão) avisa uma vez só. Um aviso aberto por vez, 10 min entre avisos, um único lembrete depois de 15 min. Com duas conversas assinadas, vai só à mais recente.
- **Acionamento indevido:** espera a Joana terminar o que faz (3 min) e o evento do D1 ainda não confirmado (até 45 min). Se a situação muda antes da entrega, o aviso é encerrado.
- Se ela já sabia que podia seguir e nada anda, avisa uma vez depois de 30 min, só com ninguém trabalhando.

Prazos em `d8_retomada.prazos` (carencia, ativa, parada, entre, lembrete, evento_aberto, folga); mudam sem reinstalar.

## Instalar, ligar e reverter (só com ordem do Renato)
1. `sql/retomada.sql`: cria o esquema `retomada_d8`, desligado e sem agenda.
2. D1: `node edge/encaixar-retomada.mjs <nucleo.ts> <destino>`, revisar e publicar `mcp-eventos-prova`. Serve sobre o v0.3 `e085645` e sobre ele com o evento da vigia.
3. A Joana assina `solutions.estudio.retomada` no ChatGPT.
4. `sql/retomada_ligar.sql`: **é a ativação**. Recusa se faltar o passo 1 ou 3.

Reversão: `sql/retomada_desligar.sql` (para na hora e encerra o que está a caminho) e `sql/retomada_volta.sql` (remove o esquema). Estrutura, permissões, configuração e agendas voltam idênticas (IR-10). Ficam só os envios já feitos, que são histórico do canal. A borda volta republicando o núcleo anterior; sem o ciclo, o evento publicado é inofensivo.

## Testes
```
DENO=<deno 2.1+> bash retomada-automatica-d8/testes/rodar.sh    # tudo: IR-01 a IR-15 e RT-01 a RT-20
SO=casos bash retomada-automatica-d8/testes/rodar.sh            # só os casos
SO=mutacoes bash retomada-automatica-d8/testes/rodar.sh         # 25 defeitos plantados
```
Real no laboratório: Central, eventos v0.3 do D1 (banco e núcleo da borda) e este SQL, em PostgreSQL 16 descartável. Simulado: ChatGPT, `pg_net`, `pg_cron`, sessões dos desenvolvedores e a passagem do tempo. Saídas em `evidencias/`.

A consulta que mede a situação também foi rodada no HML em transação só de leitura (26/12, 10h28 Bahia) e funcionou com as tabelas reais.

## Limites
- Não há prova com o ChatGPT real nem no HML ligado. O que a Joana faz depois de acordar depende dela; o texto orienta, a Central barra.
- As tarefas ficam `atribuida` no HML mesmo depois de prontas. Por isso pode sair um aviso sobre assunto sem próximo passo: um por conclusão, nunca repetido, e o texto manda não emitir nada.
- Usa o intervalo cheio. Onde a Central dispensa o intervalo por conclusão, o aviso sai mais tarde do que poderia (até 30 min no D3).
- Se os alertas da vigia (`d96edb6`) forem ligados, uma ordem parada na fila pode aparecer nos dois avisos.
- Banco inteiro parado: nenhum aviso.
- Cada aviso acorda uma conversa do ChatGPT e conta no uso da conta dela. Não há serviço pago novo.
