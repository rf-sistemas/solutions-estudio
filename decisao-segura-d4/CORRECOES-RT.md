# Correções do parecer D3 `cbf91c9`, sobre `1981f5f`

Laboratório; nada no HML. Os testes do portão do D3 estão em `testes/portao-d3/`, byte a byte iguais aos dele.

| Achado | Correção | Portão D3 | Testes a mais |
|---|---|---|---|
| **RT-1** publicação presa quando o `main` muda a mesma tela | (a) o início relê o `main` e é recusado se a tela não for o "antes" aprovado, ou se mexeram em arquivo do relatório técnico; (b) `incorporada` registra o fato de o commit estar no `main`, e `conteudo_no_main` guarda à parte se o conteúdo ainda é o aprovado. Repetir o pedido de início avisa se o `main` mudou depois | RT-1a, RT-1b | G1, G2, G3, E7, L9 |
| **RT-2** chave do início perdida | interrupção assinada pelo Renato (`tipo: "interromper"`), com o `main` lido, confirmação de que quem publica parou e validade só para o início visto | RT-2 | G4, G5 |
| **RT-3** versão desistida que aparece no `main` | a leitura e o aviso ficam gravados na retirada; `conferir` alerta também com a tarefa encerrada ou devolvida; comprovar repete o alerta | RT-3 | G6 |
| **RT-4** conferidor acusa violação falsa | **proposta** ao dono do arquivo, em `proposta-conferidor/`. O oficial não foi alterado | RT-4 só com a proposta | W1 |
| **RT-5** serviço fora dos projetos dele | `emissores.projetos` conferido nas três rotas de publicação e de novo no banco | RT-5 | G7 |
| **RT-6** tarefa travada | início recusado; o texto do Renato segue no item de trabalho até sair a versão nova | RT-6a, RT-6b | G8, G9 |
| **RT-7** *squash* | o conteúdo também é comparado: interromper, desistir e ajustar são recusados. Juntar em seguida o commit autorizado resolve | RT-7 | G10 |
| **RT-8** impasse no banco | mesma ordem de travas da rota antiga e nova tentativa automática | RT-8 | G11 |
| **RT-9** parecer depois do início | repetir o pedido, `conferir` e `situacao` avisam | RT-9 | G12 |

## Encontrado no caminho e corrigido

- Autorizar com a tarefa travada fechava a decisão do limite; com o RT-6, nada mais a destravaria. Autorizar agora também espera (G8).
- Desistir com a tarefa travada fechava a decisão do limite em nome do Renato, sem assinatura. Agora o fechamento sai em nome da Central (G8).

## Testes já aprovados que mudaram, e por quê

- **E7 e L9** exigiam recusa quando o `main` tinha outro conteúdo. O RT-1 pede o contrário: registrar o fato e anotar a diferença. Só essas verificações mudaram.
- **N8** passou a informar a leitura do `main`, que o banco agora exige.
- No teste RT-2 do D3, o auxiliar `c.interromper` do nosso laboratório segue a recusa e usa a interrupção assinada, como a tela fará. Sem assinatura, o Renato continua recebendo 403.

`DECISAO-MAESTRO/1`, `CONTRATO-D8.md` e `cliente/decisao-cliente.mjs` continuam idênticos aos da `825bd24`.
