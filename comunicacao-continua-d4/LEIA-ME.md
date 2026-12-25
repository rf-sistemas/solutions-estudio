# Comunicação contínua Solutions ⇄ Joana (D4, 25/12/2026)

**Situação:** laboratório. Nada foi aplicado, implantado, mesclado ou ligado, e não houve despesa. O HML não foi consultado. Instala **desligado**.
**Base:** `main` 9c1c9fe. Só esta pasta é nova; nenhum arquivo existente mudou.

## O problema
A caixa de mensagens do canal (`estudio_joana.recebimento`, D4) é durável: sabe o que está sem resposta.
Quem avisa a Joana (eventos v0.2, D1) não olha para ela: olha para a hora da mensagem e a da assinatura do ChatGPT.
Quando algo falha no meio, a mensagem fica na caixa e ninguém avisa a Joana. O D1 já tinha registrado parte disso como R-5, fora do escopo do v0.3.1.

## O que muda
A caixa passa a comandar os avisos, pelo mesmo canal de eventos, a mesma borda e a mesma agenda de 1 minuto. Não há fila nova.

| Situação | Hoje | Com o canal contínuo | Prova |
|---|---|---|---|
| ChatGPT volta com endereço novo | perde o aviso | sai uma vez no novo | CC-02 |
| Mais de 24 h sem assinatura | perde | sai na volta (até 7 dias) | CC-03 |
| Pedido de despacho perdido | perde | pedido de novo, mesmo eventId | CC-04 |
| ChatGPT fora do ar por mais de ~30 min | perde | tenta a cada hora, mesmo eventId | CC-05 |
| Endereço responde 410 e é refeito | perde | sai | CC-06 |
| Pedido de correção do solicitante | não avisa, e a leitura dá 404 | avisa e lê | CC-07 |
| Aviso aceito, Joana não responde | fica parado | lembra: 10 min, +30 min, +4 h, +24 h; depois só lista | CC-08 |
| Duas conversas da Joana assinadas | avisa as duas | avisa uma | CC-09 |
| Já respondida, com aviso ainda tentando | continua avisando | para | CC-10, 11 |
| Resposta por `comentar_demanda` com a tela fechada | só entra quando alguém abre a conversa | o ciclo importa | CC-17 |

A última linha é a dependência da sessão do Renato que existia do nosso lado.

**Sem duplicar:** um aviso é (mensagem, assinatura, número), com eventId fixo. Se a borda cair depois de entregar, o reenvio leva o **mesmo** `webhook-id`:
a entrega é "pelo menos uma vez", e quem descarta a repetição é o ChatGPT. Na volta, a porta `responder` do canal já recusa a segunda resposta (CC-16).
**Se este código falhar:** o ciclo não cai, o v0.2 assume e o despertar do D1 segue (CC-19).

## O que não foi tocado
Central, coordenador, continuação por eventos, ritmo e despertar (`solutions.estudio.desenvolvedor`) do D1. O teste compara `pts_hml`, `estudio_joana` e `joana_memoria` antes e depois: idênticos.
Do canal de eventos mudam dois trechos, com âncora conferida: uma chamada em `prova_eventos_ciclo` e o filtro da leitura em `prova_eventos` (op `mensagem`).

## Provas (`evidencias/saida-testes.txt`)
| Prova | Resultado |
|---|---|
| Laboratório = HML nas duas funções do D1 (MD5 que ele registrou) | 2/2 |
| Suíte no código de hoje | 7 de 18; as 11 falhas são a tabela acima |
| Suíte com o canal contínuo, sobre v0.3 e sobre v0.3.1 | 29/29 e 29/29 |
| Suítes do D1 sem alteração, com o canal ligado | v0.3 14/14; v0.3.1 20/20 |
| Volta; instalar antes ou depois do v0.3.1 | esquema idêntico |
| Defeitos plantados | 31/31 pegos, em duas rodadas (na primeira, 4 escaparam e os testes foram reforçados) |

Repetir: `DENO=caminho bash comunicacao-continua-d4/testes/rodar.sh` (cerca de 8 min; precisa de um clone do `solutions-tests` ao lado). O ChatGPT, o pg_net e o relógio são simulados.

## Roteiro no HML (só com auditoria do D3 e autorização do Renato)
1. De preferência, o v0.3.1 do D1 primeiro: a conferência dele compara o MD5 do ciclo, que este pacote muda.
2. `sql/conferir_antes.sql` (só leitura): três "ok", e quantas mensagens das últimas 24 h podem ser avisadas ao ligar.
3. `sql/canal_continuo.sql`. Nada muda no comportamento: continua o v0.2.
4. `sql/ligar.sql`. Acompanhar com `sql/acompanhar.sql`.
5. **Desligar na hora:** `select public.prova_eventos_canal('desligar');`. **Voltar tudo:** `sql/canal_continuo_volta.sql`.

## Limites
- **A assinatura do ChatGPT vale no máximo 24 h e só o ChatGPT a renova.** Sem renovação, a mensagem espera na caixa e não se perde, mas a Joana não é acordada.
  Falta medir no HML se ele renova com o Renato desconectado (consulta 2 de `conferir_antes.sql`).
- O aviso sai no ciclo de 1 minuto. O tempo do ChatGPT para agir depois disso não é nosso.
- Passados 7 dias ou 4 lembretes, a mensagem não é mais avisada: aparece em `situacao`.
- Confirmada sem resposta também não gera lembrete: aparece em `situacao`.
- Avisos internos (aprovado, aprovação visual, vínculo recusado) continuam sem acordar a Joana: o contrato do evento só tem `pedido` e `mensagem_solicitante`.
  Por isso a correção sai como `mensagem_solicitante`, e a leitura mostra o tipo verdadeiro.
- O `mcp-estudio` v26 usa o módulo antigo do canal, sem `responde_a`: com duas mensagens abertas no mesmo pedido, uma resposta encerra as duas.
  O módulo novo já está no `main` (`joana-estudio-d4/mcp/joana-estudio.ts`); trocar é do D1.
- Se o `prova_eventos_dev` do D1 falhar, a transação do ciclo inteira se desfaz, como hoje; o ciclo seguinte refaz.
