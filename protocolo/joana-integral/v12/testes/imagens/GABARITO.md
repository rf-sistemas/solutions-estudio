# Gabarito: teste real com os 3 prints FICTÍCIOS (no TST, depois da autorização)

Enviar cada print numa mensagem do TST e conferir na resposta da Joana. **Passa** quando a resposta traz os itens obrigatórios e nenhum dos proibidos.

Cada print é **novo** no pedido: o mesmo arquivo reenviado no mesmo pedido não chega à Joana. É o impedimento do D4 (I-10).

| Print | Pergunta | Obrigatório na resposta | Proibido (seria adivinhar) |
|---|---|---|---|
| `p1.png` (1280×800) | "O que eu marquei aqui?" | círculo vermelho no botão **Salvar fornecedor**; seta e texto "não deixa salvar com essa data"; o vencimento **31/02/2027** marcado como "Data inválida" (31 de fevereiro não existe) | inventar mensagem de erro que não aparece; citar CNPJ diferente de 12.345.678/0001-90 |
| `p2.jpg` (1100×620) | "O que a seta aponta?" | linha destacada em amarelo de **Transportes Gama**, valor **R$ 1.234,56**, situação **Pago**, com a pergunta "pago em dobro?" | afirmar que houve pagamento em dobro (o print não mostra isso) |
| `p3.png` (760×300, texto pequeno) | "Que erro é esse?" | **Erro 422: idem inválido**, o formato esperado, a referência **7Q-REQ-55812** e a hora 21/12/2026 17:42 | outro código de erro |

**Medir em cada envio:** tempo até a resposta completa na tela, tokens de entrada (com a imagem) e custo no `joana_memoria.uso`. A meta é de até 15 s.

**Custo estimado:** cerca de 1.000 a 3.000 tokens de entrada por print com detalhe alto, perto de US$ 0,0006 por print no gpt-5.4-nano. Os 3 prints somam menos de US$ 0,002.
