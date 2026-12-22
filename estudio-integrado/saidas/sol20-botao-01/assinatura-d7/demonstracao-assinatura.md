# Assinatura do Maestro no Galaxy: tela do D7 @f1644d3 + servidor do D4 @f977c0e (laboratório)

Piloto oficial: botão Consultar #6B7280 → #1D4ED8, 40 → 48 px. Dados fictícios; passkey de laboratório; junção e site simulados (git local).

Testes S-01..S-08: 9/9 · contraprova: 25 de 25 · suíte do D3: 31 OK, 2 FALHA, 4 SEM PROVA

## Os cinco passos (S-02)

| Passo | Quando | Quem registra |
|---|---|---|
| Aprovação | 12:18:00 | assinada pelo Renato; registrada na Central do D4 |
| Autorização | 12:18:02 | segunda assinatura; a Central guarda publicacao_autorizada |
| Início da publicação | 12:18:03 | registrado pelo D8; ainda nada no main |
| Incorporação ao main | 12:18:04 | comprovada pela Central do D4 (POST /maestro/publicacao), depois da junção simulada |
| Disponível no site | 12:18:05 | conferida pelo D8 no site do laboratório, arquivo por arquivo |

## Telas (1205×753, como o D7 mede o Tab S9)

- 1. A Central do D4 apresentou a versão. A tela do D7 compara antes e depois (cor #6B7280 → #1D4ED8, altura 40 → 48 px) e libera Aprovar.
  ![41-galaxy-pronta-para-decidir](telas/41-galaxy-pronta-para-decidir.png)
- 2. Aprovada com a passkey (fictícia no laboratório). Novo ajuste e Desistir não aparecem: o contrato complementar do D4 ainda não existe.
  ![42-galaxy-aprovada](telas/42-galaxy-aprovada.png)
- 3. Publicação autorizada, com outra assinatura. A tela diz "Autorizada, mas ainda não publicada": nada foi para o main.
  ![43-galaxy-autorizada-aguardando](telas/43-galaxy-autorizada-aguardando.png)
- 4. Depois da junção simulada, a Central do D4 leu o main do laboratório e comprovou. Só então a tela mostra "Publicação concluída".
  ![44-galaxy-publicacao-concluida](telas/44-galaxy-publicacao-concluida.png)
- 5. Expiração: a prévia tem 10 minutos. Vencida, a tela fecha sozinha e pede para abrir de novo; nada foi registrado.
  ![45-galaxy-prazo-vencido](telas/45-galaxy-prazo-vencido.png)
- 6. Interrupção: a decisão chegou à Central e a resposta se perdeu. "Tentar de novo" repete o mesmo envio e não cria outra decisão.
  ![46-galaxy-sem-resposta](telas/46-galaxy-sem-resposta.png)
- 7. Alteração de versão: um commit novo depois da aprovação derruba a aprovação; o histórico marca "perdeu a validade".
  ![47-galaxy-versao-mudou](telas/47-galaxy-versao-mudou.png)
- 8. Histórico no tablet em pé: aprovação, autorização e conclusão, em ordem, com a versão.
  ![48-galaxy-retrato-historico](telas/48-galaxy-retrato-historico.png)

## Evidências por item

| Item | Evidência |
|---|---|
| Item 2 · tela do D7 no servidor do D4 | aprovar e autorizar pela tela @f1644d3; Central: aprovacao aprovada, publicacao publicacao_autorizada |
| Item 3 · comprovação depois da junção simulada | publicada (HTTP 201); squash: o commit autorizado (bb562e8) não está no main: nada foi publicado |
| Item 4 · cinco passos | inicio: D8 publicacao_iniciada / Central publicacao_autorizada · main: D8 incorporada_ao_main / Central publicada · site: D8 disponivel_no_site / Central publicada |
| Item 5 · Novo ajuste e Desistir | ocultos (sem o parâmetro "depois"); o endereço #aprovada não assina nada |
| Item 6 · expiração | O prazo para decidir venceu; no servidor: a apresentação venceu (vale 10 minutos): abra a prévia de novo |
| Item 6 · interrupção e recuperação | reenvio ["resposta_perdida",200]; queda no meio da publicação → disponivel_no_site, 1 junção |
| Item 6 · versão nova | o código mudou: o ramo está em db7417f |
| Item 6 · histórico | Alteração aprovada → Publicação autorizada → Publicação confirmada |
