# Joana integral no Solutions — v1 (D1, 21/12/2026)

Ordem: retificação "Joana integral no Solutions" (autorização: Renato Couto). Itens 1 a 3 atendidos aqui. **A mensagem chegou cortada no item 3**: o resto ainda não foi recebido.
Situação: **desenvolvido e testado só no ambiente local.** Nada foi aplicado no HML, nada foi implantado, nenhuma chave foi criada e não houve gasto.

## O que faz

1. **Joana única no Estúdio.** O Renato escreve no Estúdio e a Joana responde no próprio Estúdio. A resposta entra pela mesma porta da Joana de hoje (`estudio_joana('responder')`), na mesma cadeia de eventos e com o mesmo histórico. O ChatGPT não precisa estar aberto.
2. **Memória centralizada** (`joana_memoria`):
   - Os registros só aceitam inclusão.
   - Os escopos são `global`, `projeto:x` e `demanda:DEM-…`.
   - A Joana só **propõe** itens. Quem aprova, recusa ou revoga é o Renato.
   - Só entra no contexto o que está aprovado, e só no escopo do pedido em questão: o MR não vê a memória do SOL.
3. **Transferência autorizada do ChatGPT.** O Renato cola no Estúdio a lista que o ChatGPT devolve (modelo em `memoria/MODELO-EXPORTAR-DO-CHATGPT.md`). As linhas viram itens pendentes, as linhas fora do formato voltam listadas e o lote fica guardado com o hash.
4. **Resposta imediata:**
   - um gatilho no banco dispara a função quando a mensagem é gravada (sem esperar o agendador de 1 minuto);
   - a função chama o modelo da OpenAI com streaming;
   - o texto vai sendo gravado em `rascunhos`;
   - o Supabase Realtime leva o texto para a tela (`tela/rascunho-ao-vivo.js`).

## Proteções

- A chave começa **desligada**. Só o Renato liga.
- Teto de gasto por dia, de **US$ 1,00** por padrão. Acima disso, a Joana não chama o modelo e avisa na tela.
- O custo só é registrado com o preço do modelo cadastrado; nada de valor inventado.
- As operações da função exigem o papel de serviço. O segredo do gatilho fica no Vault e o da OpenAI nos segredos da função.
- Uma falha do modelo não grava resposta na cadeia: o erro aparece no rascunho.
- Cada mensagem é respondida uma vez só. A mesma mensagem não gera uma segunda resposta.

## Medições: do envio até a tela (Chrome)

Passos medidos: gatilho → função → modelo simulado → rascunho → tela. O modelo é simulado, e o tempo da rede até a OpenAI não está incluído.

| Perfil | 1º texto na tela | Resposta completa |
|---|---|---|
| Só a infraestrutura | 13 ms | 66 ms |
| Modelo rápido (gpt-5-mini, esforço baixo) | 0,8 s | 2,7 s |
| Raciocínio curto | 4,0 s | 6,5 s |

- A meta de 10 a 15 s cabe, com folga, nos perfis rápido e curto.
- Custo estimado: cerca de US$ 0,002 por mensagem (4.000 tokens de entrada e 500 de saída no gpt-5-mini), cerca de US$ 3 por mês com 50 mensagens por dia.

## Testes

- `npm test`: 10 de 10 testes passaram (JI-1 a JI-10).
- `node testes/mutacoes.mjs`: 12 de 12 mutações foram pegas.
- Achados corrigidos durante os testes:
  1. A conferência do papel de serviço deixava passar um login sem esse claim, porque `false or null` resulta em nulo. Corrigido com `coalesce`; o caso está coberto pelo JI-7 e pela MJ-11.
  2. O rascunho final não fechava quando o texto vinha aparado.

## O que depende do Renato (nada disso foi feito)

1. **Aprovar a aplicação no HML** de `sql/joana_integral_v1.sql`.
   - O arquivo cria um gatilho na tabela `estudio_joana.eventos`, que é área do D4/D7. Precisa da concordância deles.
2. **Criar a chave da OpenAI** com limite de gasto no painel da OpenAI, e gravar dois segredos na função: `OPENAI_API_KEY` e `JOANA_INTEGRAL_SEGREDO`. Esse segundo segredo também vai no Vault, como `joana_integral_segredo`. Só o Renato digita os segredos.
3. **Autorizar a implantação** da função `joana-integral` e indicar `url_funcao` e `renato_uid` na configuração.
4. **Ligar.**
   - Com a Joana integral ligada, a resposta pela API chega antes da resposta pelo ChatGPT.
   - Para não haver duas respostas, é preciso desligar o encaminhamento ao ChatGPT para esses pedidos. Essa é uma decisão do Renato.
5. **Encaixar o módulo da tela** no painel, que é área do D6/D7. Antes, precisa da imagem para aprovação.

## Arquivos

- `sql/joana_integral_v1.sql`: a proposta de migração.
- `sql/prelude-teste-local.sql`: só para o teste local.
- `funcao/nucleo.mjs`: núcleo da função (Deno e Node).
- `funcao/index.ts`: a função do Supabase.
- `tela/rascunho-ao-vivo.js`: o módulo da tela.
- `memoria/MODELO-EXPORTAR-DO-CHATGPT.md`: o modelo da transferência.
- `testes/`: os testes, as mutações e a saída da medição.
- A réplica do esquema do HML e o retrato somente leitura ficam no solutions-tests (privado).
