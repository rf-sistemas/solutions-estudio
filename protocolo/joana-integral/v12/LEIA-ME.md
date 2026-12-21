# Joana integral v1.2: prints e imagens na comunicação rápida (TSK-20261221-EPWFC3)

D1, 21/12/2026. **Proposta testada em ambiente isolado. Nada foi aplicado nem implantado. Nenhuma imagem real foi acessada e não houve gasto.**

## Como funciona

1. A trava da v1.1 reserva a mensagem.
2. `joana_integral_imagens` (SQL novo, só leitura, só para o serviço e com o segredo do Vault) devolve as imagens da **mesma mensagem** (`anexos.seq_evento = seq`), conferindo que:
   - a mensagem pertence ao **mesmo pedido**;
   - a mensagem é **do solicitante**.

   O caminho no Storage é montado como na op `anexo` do D4: `projeto/solicitante/sha256`.
3. **Privacidade.** É exigida a mesma ciência assinada do Renato que o D4 já exige (B-3, `anexos_para_joana`). Sem ela, nenhum byte sai do Storage, e a Joana é avisada de que **não** recebeu a imagem.
4. A função baixa o arquivo do bucket privado e **confere o SHA-256**. A imagem vai ao modelo como `input_image` em data URL (nada de link público), com detalhe alto e `store:false`.
5. **Instruções de leitura** (só quando há imagem):
   - ler os textos;
   - apontar círculos, setas e destaques;
   - dizer o que está ilegível;
   - nunca descrever uma imagem que não recebeu.
6. Tudo o que não puder ser aberto vira uma **nota explícita** para a Joana: PDF, GIF, arquivo trocado, arquivo ausente, acima do limite.
7. **Limites:**
   - 4 imagens por mensagem;
   - 10 MB por imagem;
   - o arquivo que ainda está subindo tem 3 tentativas a cada 300 ms.

   Mensagem sem imagem: o pedido ao modelo é **idêntico** ao da v1.1 (velocidade preservada).

O núcleo (5b5eea1) e a trava da v1.1 **não mudam**. Volta: `joana_integral_v1_2_imagens_volta.sql`.

## Testes

- `v12.test.mjs`: **10/10**, com PG16 local no estado implantado + v1.1 + v1.2 e com Storage e modelo simulados.
- `mutacoes.mjs`: **10/10** pegas.
- Regressão: os testes da v1.1 rodaram com o atender da v1.2 e passaram **10/10**.
- Preparo de 3 prints (um de 838 KB): mediana de **53 ms**.

## Impedimento (D4)

`estudio_joana.anexos` tem chave primária `(protocolo, sha256)` e grava com `on conflict do nothing`. Por isso, o **mesmo print reenviado** em outra mensagem do mesmo pedido continua vinculado só à primeira mensagem. A mensagem nova chega à Joana sem a imagem, e nada indica que havia uma. A evidência está no teste I-10.

A correção cabe ao D4: vincular o anexo por mensagem, por exemplo com uma tabela de ligação `(protocolo, seq_evento, sha256)`.

## Depende do Renato

1. **Ciência `anexos_para_joana` do projeto TST**, assinada com passkey pela op `registrar_ciencia`. Hoje **não existe** nenhuma ciência no banco.
   - O texto atual da ciência fala em "Joana (ChatGPT, provedor externo)". Na v1.2 o envio é para a API da OpenAI (mesma empresa), então cabe ao D3 conferir se o texto cobre esse caso.
2. **Autorização** para aplicar `joana_integral_v1_2_imagens.sql` e reimplantar `joana-integral-tst` com `imagens.mjs` e o `atender.mjs` v1.2.
3. **Teste real** com os 3 prints fictícios (`testes/imagens/GABARITO.md`), custo abaixo de US$ 0,002, dentro do teto que já está em uso.
