# Identificação persistente por operação (D8)

**Situação: proposta em laboratório.** Nada aplicado, implantado ou ligado. É um acréscimo sobre o patch `eb1124e`, que está sobre a v28 `167d059`. Nenhum arquivo da v28 nem do patch mudou: só entrou esta pasta.

## A regra

Cada escrita da Joana recebe um código guardado no servidor e entra na fila do seu alvo. Só grava quem informa em `apos` a última operação daquela fila. Quem não informa recebe a lista do que já foi feito, e nada é gravado. A regra não depende de texto, prazo, sessão nem memória.

| Situação | Resposta |
|---|---|
| `apos` = última da fila | executa |
| sem código, antigo, inventado, de outro login ou de outra fila | `conferir`, com a lista e a `ultima` |
| igual a uma já feita | `repetida`, com o resultado |
| código certo, mas texto parecido nas últimas 24 h, ou ordem nova sem citar a ordem anterior da tarefa | `conferir`; segue com `distinta_de` |
| interrompida ou parcial | `operacao_retomar` com o código: texto original e número de ordem reservado |

## Arquivos

- `ROTEIRO-D1.md`: integração, passo a passo, e volta.
- `sql/operacao.sql`, `sql/conferir.sql`, `sql/volta.sql`: esquema `joana_op` e a porta `public.joana_operacao`.
- `mcp/operacao.ts`: envolve o `reg()` da Edge. `implantacao/encaixe-v28.mjs`: gera o índice a partir da v28.
- `testes/`, `evidencias/`, `SHA256SUMS`.

## Testes

Aprovados no protótipo e não repetidos (`evidencias/testes-prototipo.txt`, `contraprovas.txt`): 15 no banco, 5 na Edge e 13 de 13 contraprovas. As simulações sobre 673 escritas reais deram 0 duplicadas e 0 perdidas.

Ao versionar, o código mudou em cinco pontos, e só o que eles tocam foi testado de novo: ID-04, ID-07 e ID-09 no banco, 10 de 10 na Edge v28 em laboratório (`testes-edge.txt`) e 2 contraprovas.

1. **Correção:** `estudio_encaminhar` não recebe o projeto, e a fila de criação dele ficava errada fora do projeto teste. Agora criar tarefa é uma fila só (EX-06).
2. **Correção:** o número da tarefa entrava na comparação de textos e fazia notas curtas parecerem repetidas (EX-10).
3. O efeito no PTS e a conclusão ficam na mesma transação sem alterar `public.pts_hml_joana` (EX-03, EX-07).
4. Nota para agente grava a nota como passo e usa o número de ordem reservado (EX-08).
5. O esquema ganhou o nome definitivo, permissões e volta (EX-09).

O histórico usado no ID-14 não está aqui, porque o repositório é público: são resumos e horários de escritas reais. SHA-256 do arquivo: `8994da129c118279d38f02bbc920193498a759c66ad68f6d6b7ef967e20f9f2e`.

## Limites

1. Quem compara a lista é o modelo. Se disser que é outra quando é a mesma, grava, mas fica registrado o que ele citou.
2. Código guardado, conteúdo esquecido e **nota** refeita com palavras bem diferentes: passa. Ordem não passa.
3. **Mesma transação só para nota, criação de tarefa e pedido de decisão; ordem é protegida pelo número reservado.** `registrar_demanda`, `registrar_achado`, `propor_regra`, `comentar_demanda` e `memoria_*` gravam direto: se a conexão cair depois de gravar e antes de concluir, aparecem como interrompidas, e retomar duplicaria. `estudio_responder` e `estudio_encaminhar` têm proteção própria no canal, exceto com `nova=true` ou `avulsa=true`.
4. Aparecem até 50 operações não vistas por fila; o resto é contado em `nao_mostradas`.
5. Chamadas a mais: 3% com uma conversa ou lendo antes; 83% com 4 conversas alternando na mesma tarefa sem ler.
6. Não testado: ChatGPT real, HML real e `ordem_emitir` completa na Edge (exige a chave da Joana).
