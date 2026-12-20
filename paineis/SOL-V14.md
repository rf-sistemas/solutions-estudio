# SOL v14 — candidata (D7, Demanda 20)

Ramo isolado `claude/d7-sol-v14`, a partir da SOL v13 publicada (`9619f73`). Sem merge, publicação, serviço pago ou despesa.
Os quatro modos aprovados da v13 (Estúdio completo, 30/70, sistema em tela cheia, janela independente) não mudaram.

## O que entrou (um commit por item)

| Item | Commit | Resumo |
|---|---|---|
| D-1 ditado individual | 36ef3cf | A preferência do ditado (`sol-ditado-v1`, do D6) passa a ser de cada pessoa. Ao sair, só "ligado" fica guardado em nome da pessoa e a autorização externa é apagada. Aba fechada sem Sair: a autorização de A não vale para B. Sair recarrega a página, e por isso nada da sessão fica na memória. O arquivo do D6 não foi alterado. |
| D-2 print sem dono | 57f9dbf | O print que chega sem ninguém conectado é descartado na hora, inclusive do cache. O cartão "Ele é seu?" saiu. Depois do login aparece um aviso. |
| D-3 sessão vencida | 2538c0c, afafa13 | Na saída automática, o rascunho fica guardado por 30 minutos e só volta para a mesma pessoa. Se outra pessoa entrar, ele é apagado; passado o prazo, também. A tela de entrada explica isso. Vários 401 ao mesmo tempo não apagam o rascunho guardado (achado na contraprova V-03 do D5). |
| Mesmo projeto | 2538c0c | Tocar de novo no mesmo projeto não faz mais o rascunho sumir (achado da conferência da v13 no ar). |
| D-4 anexos | 9ba1214 | O anexo que já subiu não sobe de novo no reenvio: usa o mesmo número e o mesmo SHA-256. A lista é zerada quando o Motor aceita o pedido, ou ao Sair. |
| Etapa 5 do D6 | 47d4932 | A comparação visual (`ee38cdb`) entrou com botão próprio: a aba "Comparar versões", um item no menu Modos e o botão "Comparar" na faixa da tela cheia. Ela abre numa camada que cobre o Estúdio, e o botão dela leva à tela cheia do aparelho. Atalho: Alt+V. |
| Etapa 6 do D6 | efa0b0e | Integridade dos anexos (`a5df514`). O pacote `sol.anexos-d6/1` é conferido byte a byte e substitui os anexos do rascunho (original, recorte, marcada, áudio e texto inteiro). Pacote adulterado é recusado com aviso. Ao subir, o Estúdio informa o SHA-256 e o servidor confere: ele já fazia isso, e nada no servidor mudou. |
| D-5 avisos | 0a0342e | O aviso aparece acima da caixa de texto e, na tela cheia, abaixo da faixa. Ele não bloqueia o toque. |
| Versão, testes, documentos | (último) | `rf-versao` 14, suíte `testes/v14`, ajustes das suítes da v13, `reverter.sh v13`, prévia e manifesto. |

## Atalhos (conflitos resolvidos)

| Tecla | Ação | Observação |
|---|---|---|
| Alt+1 … Alt+4 | modos (v13, aprovados) | iguais |
| Alt+M / Alt+C / Alt+P | mostrar ou ocultar menu / conversa / sistema | iguais. **Alt+C continua sendo a conversa**: a comparação do D6 vinha com Alt+C por padrão e foi configurada para Alt+V (`data-atalho`, sem alterar o D6). |
| Alt+K / Alt+N | Marcar alterações / Navegar e capturar | iguais |
| **Alt+V** | Comparar versões (abre e fecha) | também funciona com o foco dentro das ferramentas do D6 |
| Esc | fecha a comparação; na tela cheia, volta ao Estúdio | com a comparação aberta, o Esc fecha só a comparação |
| N, D, C, R, P, A, H, Ctrl+Z, Ctrl+V; T | atalhos internos do D6 (marcação, captura e comparação) | só valem com o foco na ferramenta, sem Alt, e por isso não colidem |

O roteiro P-04 do D6 cita Alt+C para a comparação. No Estúdio, o atalho é **Alt+V**.

## Encaixe com o D8 (preparado, sem duplicar e sem alterar o canal do D4)

- Nenhum arquivo do D4 ou do D8 foi alterado. O Estúdio continua enviando pelo Motor e o canal do D4 não é ligado.
- No Estúdio, as mensagens das ferramentas do D6 viram **rascunho** (F-1, v13). Por isso, a ponte do D8 que lê as bolhas (`ligarPonteD6`, na tela `estudio-integrado/` do D8) não tem bolha para ler aqui. O ponto de encaixe são os eventos que já existem:
  - `d6:anexos` e `captura:anexos` (`sol.anexos-d6/1`, conferidos byte a byte; use `IntegridadeAnexosD6.paraArquivosD8` / `entregarD8`);
  - `d6:rascunho` e `captura:rascunho` (o texto e os dados originais);
  - `comparacao:decisao` e os demais eventos da comparação (sempre com `publicacao_autorizada: false`);
  - `EstudioRascunho.pendentes()` para ler o rascunho atual.
- Teste V14-08: o evento `d6:anexos` continua chegando depois de o rascunho consumir o pacote (não é interceptado).

## Aparelhos e entradas

Simulado em Chromium: computador (1400×800, mouse e teclado), Galaxy Tab deitado e em pé (1280×800 e 800×1280, toque), celular (400×800).
Eventos de ponteiro do tipo `mouse`, `touch` e `pen` foram testados nos controles (V14-10). O desenho com S Pen dentro do D6 é coberto
pelas suítes do D6. O aparelho real continua pendente: S Pen no Galaxy Tab (P-01), Compartilhar do Android (P-02), ditado real (P-03),
comparação no aparelho (P-04) e anexos com a rota real (P-05).

## Limites

- Login real e Motor real não podem ser testados daqui (proxy). Os testes simulam o Supabase.
- Um anexo que subiu e cujo rascunho depois foi abandonado continua no servidor. Apagar exigiria uma rota nova, fora do escopo.
  Ele não é duplicado, porque o servidor guarda pelo SHA-256 e pelo nome.
- O Compartilhar do Android costuma abrir uma aba nova, sem sessão. Pela regra D-2, esse print é descartado. Para usar, é preciso compartilhar com o Estúdio já aberto e conectado naquela aba. Melhorar isso exige manter o login no aparelho, o que é uma decisão do Renato.
- Apagar o texto do rascunho à mão não descarta o rascunho guardado: ele só sai quando o envio é confirmado ou ao Sair (comportamento da v13).
