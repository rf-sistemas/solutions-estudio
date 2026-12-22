# Consolidação da Joana: entrega única para homologação

D1, 22/12/2026. Ramo `claude/d1-joana-consolidada`. **Nada foi mesclado nem implantado, e não houve despesa.**

## O que foi integrado

| # | Origem | Como entrou |
|---|---|---|
| 1 | D1 Joana integral v1.5, `2220afa` | mesclada no ramo (merge local `6a346ef`) |
| 2 | D4 v5.5 + C-3c, `1b25853` | pasta `joana-estudio-d4/` trazida byte a byte (`f361dd9`); o ramo do D4 não tem ancestral comum com a main |
| 3 | main com o PR 19, `4e078b9` | base do ramo |
| 4 | Correções do pacote Joana-Solutions.zip | **não aplicadas:** o pacote não foi encontrado em nenhum ramo, no Drive, no Gmail nem nos anexos da conversa. Aguarda envio. |

## Incompatibilidades encontradas e corrigidas

Todas estão em `ab2198d`, `5aac2b6` e no commit da entrega, como propostas aos donos (ver `PROPOSTA-AOS-DONOS.patch`).

| Código | Onde (dono) | Problema no conjunto | Correção |
|---|---|---|---|
| **C-8** | SQL `registrar` + rota + cliente + adaptador (D4) | **Nova conversa com o mesmo texto e o mesmo anexo:** "+ Nova" voltava ao protocolo antigo, porque o mesmo texto em menos de 10 minutos era tratado como provável duplicata. Os anexos da conversa nova se perdiam. Isso também valia para o mesmo texto com **outro** anexo. | O pedido aceita `nova_conversa: true`, que o adaptador manda em toda conversa nova; o reenvio continua seguro pelo `pedido_id` derivado da chave. O mesmo texto com outros anexos deixa de ser duplicata. Há recuo compatível: a rota v4 de hoje recusa o campo (422 "campos aceitos") e o mesmo pedido sai sem ele. |
| **C-9** | SQL `responder` (D4) | **Indicador de recebimento manual:** a resposta da Joana integral era gravada com `por = 'joana'`, e o painel do dia mostrava "Recebimento manual" para uma resposta automática. | A resposta da integral é gravada com `por = 'rotina:joana-integral'`. Uma variável local cuida disso, sem campo que quem chama possa forjar. |
| **C-10** | adaptador (D4) | **Imagem sem texto:** com a caixa de texto vazia, o servidor recusava (texto mínimo de 3 ou 10 caracteres) e a mensagem sumia com erro. | A mensagem sai com o texto fixo "Imagem enviada sem texto." e a imagem; a Joana a recebe. |
| **C-12** | index.html (D7) | Corrida em `enviarJoana()`: o envio terminava depois de a tela trocar de painel e quebrava ao limpar o campo de texto (achado pelo S-05 do D6). | O campo só é limpo se ainda existir. |
| **C-11** | encaixe (D8) + index.html (D7) | **Nova conversa com texto e anexo idênticos (lado da tela):** o encaixe tratava a mesma mensagem como "toque repetido" por 10 minutos e devolvia o protocolo antigo sem enviar nada. | `SolCanalJoana.novaConversa(projeto, pessoa)` esquece as mensagens já entregues; o "+ Nova" chama essa função. |

O D4 já tinha validado a v1.5 sobre o C-3c (`evidencias/saida-d1-v15-c3c.txt` do D4). Não repeti essa validação: só troquei a expectativa dos meus cenários para "uma resposta por mensagem também no v5.5".

## Validação conjunta, ponta a ponta

Arquivo `testes/joana/consolidada.test.mjs`, rodado por `rodar-consolidada.sh`:

- **Tela:** a tela real da main com o PR 19.
- **Rota:** a rota real do D4.
- **Banco:** D4 v5.5 + C-3c + C-8/C-9, com a integral v1 → v1.4 → v1.5.
- **Joana:** a **função v1.5 de verdade**, acionada pelo gatilho do banco.
- **Simulados:** só o modelo (1,2 s, o pior caso medido no HML) e o transporte do Realtime.

| Cenário | Com correções | Sem correções |
|---|---|---|
| C-01 mensagens consecutivas: cada uma com a sua resposta | ok | ok |
| C-02 fora de ordem: a 1ª lenta, a 2ª respondida antes, as duas respondidas | ok | ok |
| C-03 reenvio do mesmo anexo no mesmo protocolo | ok | ok |
| C-04 imagem sem texto | ok | **falha** |
| C-05 nova conversa com texto e anexo idênticos | ok | **falha** |
| C-06 confirmação real de entrega: nada de "recebida" sem prova; "digitando" só com o trecho da função | ok | ok |
| C-07 indicador de recebimento manual: a integral não acende o indicador; a Joana pelo ChatGPT acende | ok | **falha** |
| C-08 bloqueio de imagens após a revogação (nova e anteriores) | ok | ok |
| C-09 velocidade: do toque à resposta inteira na tela ≤ 15 s | ok (3,3 a 3,9 s) | ok |
| C-10 nenhuma resposta duplicada, nenhuma sem resposta, nenhuma falha da função | ok (19/19) | ok |

## Regressões

| Suíte | Resultado |
|---|---|
| Suíte completa do D4 com as correções (d4, d4v16, d4v16sem) | 175 · 86 · 86, sem falha |
| Integral v1.5: cenários e imagens (v4, v5.5 + C-3c, v5.5 aplicada depois) | 66/66 |
| Tela consolidada sobre o **canal v4 de hoje** (ida e volta do D7) | 20/21. Cai só o J-00, que confere byte a byte os arquivos dos donos; eles mudaram de propósito (C-8 a C-11) |
| PR 19: nova conversa 4/4, conversa limpa 6/6, prévia 7/7, D5 integrado 2/2 | ok |
| Painel do D6 (comunicação) | 57/57 na maior parte das rodadas. O S-05 ("rota fora do ar") é instável sob carga paralela: main 0 de 5 falhas; integração sem as correções (`f361dd9`) 2 de 4; com a proteção da tela (C-12) 1 de 5. A causa é uma corrida latente em `enviarJoana()` (o campo de texto some se o painel muda enquanto o envio termina), que o adaptador v5 do D4 deixou mais provável. A C-12 protege esse ponto; a falha que sobrou fica para o D6/D7 investigarem. |

## Velocidade real (HML, só leitura, 22/12)

A leitura está no repositório privado solutions-tests.

- **Respostas da integral no TST:** 26.
- **Tempo da mensagem à resposta gravada:** mediana de 2,0 s, máximo de 4,0 s; nenhuma acima de 15 s.
- **Duplicação:** nenhuma.

## Arquivos

- `ROTEIRO-HOMOLOGACAO.md`: ordem de implantação, conferências e teste assistido no Galaxy Tab.
- `REVERSAO.md`: volta de cada passo.
- `PROPOSTA-AOS-DONOS.patch`: só as linhas que mudaram nos arquivos do D4, D7 e D8.
- `evidencias/`: saídas completas de todas as suítes acima.
