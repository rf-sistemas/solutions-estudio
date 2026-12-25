# Critérios dos testes reais em HML

D8, 25/12/2026. Só leitura: nada foi instalado, ligado ou alterado. As consultas estão em `conferencias.sql` (A8, A9 e A15). O roteiro completo, com o estado do HML, não fica neste repositório porque ele é público.

## Como contar acionamento, sessão e ordem duplicada

São três coisas diferentes, e cada uma tem o próprio critério.

| Termo | O que é | Reprova quando | Não reprova |
| --- | --- | --- | --- |
| Acionamento | A Central pede ao agente para começar. É aceito quando a resposta é 2xx | Aceitos passam de 1 mais o número de retomadas | Pedido que falhou e foi refeito |
| Sessão real | O agente registra `sessao_iniciada` | Sessões diferentes nesse registro passam de 1 mais o número de retomadas | O mesmo registro gravado duas vezes. No D1, o texto da sessão muda a cada fase, e isso não é outra sessão |
| Ordem duplicada | Dois códigos para o mesmo desenvolvedor, tarefa e finalidade, sem a segunda citar a primeira | Qualquer linha na A9 | Continuação que cita a anterior, ou a mesma ordem acionada de novo |

Acionamento aceito e sem sessão depois de 20 min é caso para investigar, não duplicidade.

## Alertas da vigia

Antes de ligar a vigia, a A15 mostra os alertas que sairiam naquele momento, com as mesmas regras da `ef74a75` e sem gravar nada. Todo alerta que chegar precisa estar nessa lista ou ter um fato novo que o explique. Alerta sem fato reprova.
