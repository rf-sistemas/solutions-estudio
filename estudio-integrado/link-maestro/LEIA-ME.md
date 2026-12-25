# Link da tela de assinatura do Maestro (D8)

Monta o endereço de `assinatura-maestro/central.html` (D7) para o aviso da entrega. Não envia, não grava e não acessa a rede. Laboratório: a página ainda não está publicada.

    node estudio-integrado/link-maestro/gerar-link.mjs --tarefa TSK-... --demanda DM-... --tela pasta/arquivo.html
    node estudio-integrado/link-maestro/gerar-link.mjs --tarefa TSK-... --demanda DM-... --relatorio pasta/arquivo.json
    node estudio-integrado/link-maestro/gerar-link.mjs --tarefa TSK-... --demanda DM-... --commit <40 letras> --repo <clone>

- Com `--commit`, acha a tela mudada na entrega. Se houver mais de uma, pede que se informe qual.
- Tela com script, caminho inválido ou commit já no `main`: o link não é gerado, e o motivo aparece.
- A demanda é sempre informada por quem entrega. A Central não a tem antes da primeira decisão.
- O programa não consulta a Central: não sabe se a tarefa tem entrega e parecer registrados.

Testes, com a página do D7 em `428d5a2`: `node --test estudio-integrado/link-maestro/gerar-link.test.mjs` (3 de 3).
