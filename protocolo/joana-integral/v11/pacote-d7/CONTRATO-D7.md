# Contrato definitivo para o D7: resposta rápida da Joana na tela (TST)

D1, 21/12/2026. Peça: `paineis/joana-ao-vivo.js` 1.0.0, copiada de `tela/joana-ao-vivo.js` deste pacote.
Componente de conversa: **EstudioConversa 1.0.0 do D5** (solutions-tests `claude/d5-conversa-joana` @3b51c02).

**O componente do D5 não muda.** A v18 do D7 também não é tocada: a integração é aplicada depois que o D7 fechar a v18, no mesmo momento em que entra o pacote do D5.

## 1. O que o D7 faz

O D7 aplica o pacote do D5 (`integracao-d7/aplicar.sh`) e acrescenta duas coisas:

1. Copiar `joana-ao-vivo.js` para `paineis/` e carregá-lo **antes** da linha que inicia o componente:
   ```html
   <script src="paineis/joana-ao-vivo.js"></script>
   ```
2. Na linha que o pacote do D5 põe depois de `EstudioDia.iniciar()`, trocar
   `EstudioConversa.iniciar()` por:
   ```js
   EstudioConversa.iniciar(window.JoanaAoVivo ? { fontes: JoanaAoVivo.fontes() } : {})
   ```

Desligar sem reverter: remover a linha do `<script>`. O componente volta ao padrão do D5, com leitura a cada 3 s.

## 2. O que a peça entrega ao componente: a interface `fontes` do D5

| Fonte | Comportamento |
|---|---|
| `assinar(protocolo, aoChegar)` | Supabase Realtime (WebSocket, Phoenix 1.0.0, sem biblioteca), na tabela `joana_memoria.rascunhos` filtrada por `protocolo=eq.<p>`, com o `access_token` da sessão. A RLS do banco só entrega a linha ao dono do pedido.<br>Cada mudança do rascunho chega como evento `resposta_joana` com `natureza: "trecho"` e o **texto acumulado**.<br>Quando o rascunho fica `final`, a peça lê a rota do D4 na hora e entrega a resposta **definitiva** da cadeia. Devolve a função de desligar. |
| `eventos(protocolo, desde)` | A **mesma** rota do D4 que o componente já usa: `GET {FUNC}/estudio-joana/estudio/v1/pedidos/{p}?desde=N`, com os mesmos cabeçalhos. O trecho corrente é acrescentado à resposta. |

## 3. Regras do contrato

- **Seq do trecho.** É a seq da mensagem + n/1.000.000 (n = número do trecho). Fica depois da mensagem e antes da próxima linha real da cadeia.
- **Cursor.** A peça arredonda o cursor **para baixo** antes de ir à rota, porque a rota recusa número não inteiro com 422 (regra A-10 do D4). Resultado: os eventos reais nunca são pulados, e o trecho nunca vira resposta.
- **Resposta que vale.** Continua sendo a `resposta_joana` da cadeia do D4, gravada pela porta `responder`. O trecho é só tela e não fica gravado na cadeia.
- **Duplicidade na tela.** Uma bolha só, com os marcadores `data-joana-id` do D5. O `estudio-joana.js` do D7 não vê o rascunho, porque o rascunho não está na rota.
- **Onde vale.** Só nos projetos de `JoanaAoVivo.PROJETOS`, hoje `["teste"]` (TST). Em qualquer outro projeto, a peça faz exatamente o que o D5 faz sem ela.
- **Sem Realtime** (rede que bloqueia WebSocket, Realtime fora): tudo funciona pela leitura de 3 s do D5. Só não há texto parcial.
- **Renovação da sessão.** O token novo é enviado ao Realtime a cada batida (25 s).

## 4. Provas (Chrome headless, componente do D5 lido do commit, servidor local)

| Teste | Resultado |
|---|---|
| TL-1 | Com Realtime: texto parcial em 0,64 s; definitiva completa na tela em 1,47 s (resposta gravada 1,35 s depois do envio); uma bolha; nenhum cursor fracionário |
| TL-2 | Sem Realtime: definitiva em 3,54 s pela leitura do D5 |
| TL-3 | Fora do TST: nenhuma conexão Realtime |
| TL-4 | Referência (D5 sem a peça): 3,54 s |
| TL-5 | Resposta longa: as leituras de 3 s acontecem com o trecho na tela, e o cursor continua inteiro |

**Para o D7 conferir na v18 integrada:** `node --test v11/testes/tela.test.mjs`, apontando `D5_REPO` para o clone do solutions-tests.
