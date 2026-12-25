# Interromper ordem em andamento (Renato, 23/12/2026, opção A)

Laboratório, desligado, nada aplicado no HML. Contrato da tela: `CONTRATO-TELA.md`, item 13.

**Não há mecanismo novo.** O botão gera a ordem ORD/1 da classe `cancelar`, assinada pela passkey do Renato, que a Central do D1 já aceita. O D4 acrescenta a rota na conversa e três conferências antes de entregar a ordem à Central:

1. a ordem é daquela proposta e daquela conversa;
2. o texto assinado é o desta ordem (código, proposta, desenvolvedor, título e motivo);
3. a passkey é a do Renato, conferida na rota e de novo no banco.

| Situação | Resultado |
|---|---|
| Desenvolvedor executando | recebe "ordem cancelada: pare" (410) no próximo contato; a entrega não é mais aceita |
| Ordem ainda não recebida | não pode mais ser recebida |
| Conclusão no mesmo instante | vale quem chegou primeiro; nunca os dois. O gatilho `d4_co_guarda_fase` recusa conclusão de ordem interrompida |
| Mesmo envio repetido, ou duas telas | um cancelamento só; a repetição responde 200 com o mesmo código |
| Coordenação desligada, proposta suspensa ou vencida | interrompe do mesmo jeito |
| Item interrompido | não volta sozinho: pede outra proposta |
| Auditoria interrompida | a entrega fica; outra auditoria pede nova assinatura |
| Outros itens da proposta | continuam |

A Joana avisa a interrupção na conversa, uma vez, também quando ela vem do painel ou do MCP. A linha automática da conversa agora diz só "Ordem cancelada."; antes prometia que a Joana ia avaliar.

**Limites.** O desenvolvedor só para quando volta a falar com a Central; o que já enviou ao ramo dele permanece. A tarefa no PTS continua aberta: encerrá-la é a desistência, que já existe. A ordem já emitida conta no teto da autorização.

**O que mudou:** `sql/d4_coordenacao.sql` e `sql/d4_canal_parecer_e_situacao.sql` com as voltas, `rota/coordenacao.ts`, `cliente/interrupcao-cliente.mjs` (novo), testes CO-49 a CO-54 e defeitos I1 a I16. Nenhum arquivo do D1 mudou. A implantação segue o mesmo `ORDEM-HML.txt`: nenhum passo a mais.

**Tela:** o botão e o T-4 são do D7 (`848f326`), a porta é do D8 (`952657c`). Desligada.

Testes: `bash coordenacao-d4/testes/rodar.sh "CO-(49|5[0-4])"`. Saídas em `evidencias/interromper.txt`.
