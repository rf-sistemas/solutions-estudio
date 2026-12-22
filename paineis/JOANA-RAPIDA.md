# Joana rápida no Estúdio — resposta progressiva e medição na tela (D7, 21/12/2026)

Ramo `claude/d7-joana-rapida`, com base na candidata v18 `2fcd2e4` (PR nº 17), que fica intocada. Sem merge e sem publicação.

## O que entra
1. **Conversa com a Joana do D5** (EstudioConversa 1.0.0, solutions-tests `claude/d5-conversa-joana` 3b51c02): `paineis/estudio-conversa.js/.css`, com os mesmos SHA-256 do `SHA256SUMS.integrado` do D5, e as 4 linhas do `sol-v17-conversa.patch` no index.html (commit 8747fcb).
2. **`paineis/estudio-joana-rapida.js`** (D7, 1.0.0): liga a conversa do D5 ao contrato do D1 ("Joana integral v1", 5b5eea1) pelo Supabase Realtime, e mede o tempo na tela.
3. **CJ-4 do D5**: `estudio-joana.js` não desenha `resposta_joana` com natureza `trecho` ou `recebimento`, nem `recebimento_confirmado`.

## Contrato do D1 e regra de evidência
O D1 grava `joana_memoria.rascunhos` (protocolo, seq_origem, solicitante, texto, final, erro, atualizado_em). A tabela está na publicação `supabase_realtime`, e a RLS só entrega a linha a quem abriu o pedido. O canal é `joana-<protocolo>`, com `postgres_changes` filtrado por `protocolo=eq.<DEM>`, como em `rascunho-ao-vivo.js` do D1.

| Linha recebida | O que a tela mostra |
|---|---|
| sem texto | Joana analisando (a função começou esta mensagem) |
| com texto | Resposta em andamento (trecho: o texto acumulado que a função gravou) |
| com erro | Falha, com o erro gravado |
| final | **Não é a resposta.** A tela relê a rota do D4 na hora, até 8 vezes. |
| nenhuma | Nada muda: o cartão fica em "Mensagem enviada" |

- A **resposta definitiva** é só a `resposta_joana` gravada na cadeia do D4 (`estudio_joana`), pela regra do D5 e da Central Hoje 2.3.0.
- Confirmação técnica (recebimento) nunca conta como resposta.
- Uma linha de outra mensagem (seq_origem anterior) não altera o estado do envio atual.
- Se o Realtime não conectar, a leitura incremental da rota do D5 continua valendo como rede de segurança. O SDK é o mesmo do conta.js (supabase-js 2.120.0 com integridade) e tenta de novo 3 vezes.

## Medição (toque em Enviar → resposta definitiva visível)
- **Início:** `pointerdown` ou clique em Enviar, ou Enter na caixa (`performance.now()`).
- **Ligação ao envio:** a bolha "Registrado para a Joana com o protocolo DEM-…" liga o toque ao protocolo.
- **1º trecho:** a bolha "escrevendo" tem texto e está dentro da área visível da conversa.
- **Fim:** o cartão do D5 está em "Resposta concluída", a bolha não está mais "escrevendo", o texto inteiro já foi desenhado (`= data-alvo`) e a bolha está na área visível.
- **Onde aparece:** uma linha embaixo da resposta: "Neste aparelho: toque em Enviar → resposta completa na tela em X s (1º trecho em Y s)."
- **Onde fica guardado:** `sessionStorage` `sol_medicao_joana_v1` (no máximo 50), com via `realtime` ou `leitura da rota`. É apagado no Sair. A tela também dispara o evento `estudio:joana-medida`.
- **Dois números diferentes:** o selo do D5 ("Respondida em N s") é o tempo entre os registros no servidor. A linha do D7 é o tempo real na tela do aparelho.

## Estado no HML (SELECT, 21/12 20:10Z)
- Função `joana-integral` ATIVA.
- `joana_memoria.config`:
  - `ligada = false`;
  - D1 v1.1 às 19:51Z: modelo `gpt-5.4-nano`, esforço `none`, `projetos_ligados = ["teste"]`;
  - tetos de 0,1 USD por dia e no total;
  - `url_funcao` e `renato_uid` preenchidos.
- `rascunhos`: 0 linhas. As colunas não mudaram.
- `ensaio_api`: 30 pedidos entre 18:49 e 19:03Z. Média total de 0,69 s e do primeiro trecho de 0,59 s. A Joana informou 0,90 s; os dois números ficam registrados.

## Prévia para o Galaxy Tab
Gerada por `node testes/joana-rapida/gerar-previa.mjs <saida>`. É uma **simulação marcada** ("PRÉVIA D7 · SIMULAÇÃO … nada é enviado"):
- a rota do D4 e o Realtime são simulados só nessa página;
- o código que desenha e mede é o do ramo, sem alteração;
- o módulo só aceita a marca da prévia em modo demonstração; com login, nunca.

Cenários disponíveis: ≈0,9 s (como o ensaio), resposta longa (≈4 s), sem Realtime (8 s pela rota), falha gravada, e Joana integral desligada.

## Achado para o D5 (CJ-5)
A animação do componente leva até 1,2 s por trecho e 0,75 s na resposta final (passo de 30 ms, em 40 ou 25 etapas). Com a Joana a ≈0,9 s, a resposta completa só fica visível em ≈1,8 s no tablet (medido na prévia). O componente é do D5 e não foi alterado. A sugestão é encurtar a animação quando a resposta definitiva chega.

## Dependências (não são do D7)
- **D1 / Renato:**
  - ligar a Joana integral (`ligada`);
  - incluir os projetos reais em `projetos_ligados` (hoje só "teste");
  - garantir que o mesmo pedido não receba também a resposta do caminho atual (ChatGPT), para não haver duas respostas.
- **D4:** projetar `natureza` nos eventos da rota (R-1). Sem isso, trechos gravados na cadeia seriam tratados como resposta inteira. O Realtime do D1 não depende disso.
- **Teste real no Galaxy Tab:** só com a Joana integral ligada para o projeto aberto. A medição na tela já está pronta para isso.

## Testes
- `bash testes/joana/rodar-v4.sh`: 19/19. Inclui JR-01..03 (Realtime falso no lab do D4 v4 + D8) e os ajustes J-04/J-08 para a bolha animada do D5.
- `PREVIA=<saida> node --test testes/joana-rapida/previa.test.mjs`: 5/5.
- `ESTUDIO=$PWD node --test testes/joana-rapida/d5-integrado.test.mjs`: 2/2. É a cópia do teste do D5, com a versão 18.

Regressões verdes:
- v14 e etapa 7 (fail 0); conta 29;
- demandas 15, 11/11 e 5; ressalvas 10;
- v18: monitoramento 8, Hoje 5, conjunto 4, intervalo 2;
- D6: 32, e2e 13, automático 13, mutações 15/15;
- D5: usabilidade 27/27, conversa 11/11.

## Desligar
Tirar a linha `paineis/estudio-joana-rapida.js` do index.html. A conversa do D5 volta à leitura da rota do D4.

## Correção 1.1.0 — continuidade no mesmo protocolo (21/12, ramo claude/d7-joana-rapida-correcao)
Teste real do Renato no TST, DEM-20261221-FPQS6ZSW: a mensagem seq 17 foi gravada às 20:21:52Z e a resposta seq 18 às 20:21:54Z (2,66 s), mas a resposta demorou a aparecer no tablet.
- **Causa provável:** a mensagem nova entrou num protocolo já aberto. Na versão publicada, a conversa do D5 (1.0.0) não voltava a acompanhar esse protocolo (`acompanhar` retornava sem fazer nada):
  - a leitura seguia lenta (20 s), ou ficava parada se a mensagem anterior já tinha resposta;
  - o cartão ficava preso à mensagem anterior.
  - O Realtime do HML abriu a conexão às 20:21:48Z, com o serviço ainda inicializando no servidor.
- **Conversa (`estudio-conversa.js` 1.0.1):** uma nova mensagem no mesmo protocolo rearma o acompanhamento:
  - o cartão vai para depois do novo registro;
  - a resposta anterior fica intacta e a nova ganha bolha própria;
  - a leitura volta a ser imediata;
  - o Realtime é assinado de novo.
  - A mudança é de 1 função, no arquivo do D5; está proposta ao D5 como CJ-6.
- **Joana rápida (`estudio-joana-rapida.js` 1.1.0):**
  - cada envio ganha a própria leitura rápida da rota do D4: a cada 1 s nos primeiros 20 s e a cada 2 s até 2 min, até a resposta definitiva **desse** envio;
  - o Realtime relê a cadeia ao ficar SUBSCRIBED e reconecta se o canal cair;
  - cada canal tem nome único;
  - o Realtime espera o login e o canal da Joana, em vez de desistir.
- **Medição por protocolo E sequência:**
  - cada toque vira uma medida própria (`id = protocolo@toque`), com `seq_mensagem` (pelo texto na cadeia ou pelo `seq_origem` do Realtime) e `seq_resposta` (a resposta definitiva dessa mensagem);
  - uma resposta anterior do mesmo protocolo nunca conta;
  - acima de 15 s, a linha diz "acima da meta de 15 s".
- **Testes:** JR-04 (duas mensagens seguidas no mesmo protocolo, sem linha do Realtime) e JR-05 (continuidade com anexo de imagem: mesmo SHA-256 na mesma DEM).
  - Os dois passam com a correção.
  - Os dois falham na versão publicada b5d3d7d: a resposta não aparece em 8 s.

## Ajuste visual (pedido em 21/12 às 20:59Z, no mesmo ramo)
1. A mensagem automática "Registrado para a Joana com o protocolo …" fica oculta (`.m.registro-joana`, sem altura na tela). Ela continua no fio, porque a conversa e a medição dependem dela. O envio aparece no cartão ("Mensagem enviada").
2. O cabeçalho das respostas mostra só "JOANA · COORDENAÇÃO".
   - O protocolo fica guardado na bolha: `data-protocolo` e `data-joana-id = DEM#seq`.
   - Também fica num `<span class="prot" hidden>` do cabeçalho, para quem lê o texto da conversa. O U-09 do D5 depende disso.
3. As mensagens da Joana ficam com fundo azul-claro (#eaf3ff, borda #bfdbfe, título #1d4ed8).
4. As mensagens do Renato continuam em azul-escuro, sem nenhuma mudança.
5. A comunicação rápida e o cronômetro foram preservados: a linha "Neste aparelho…" continua, assim como o tempo do cartão.

O cartão de estado do D5 continua mostrando o protocolo. Ele não é o cabeçalho da resposta.

Teste: V-01 em testes/joana-rapida/previa.test.mjs.

## PR 19 · identificação dos autores (pacote da Joana, 21/12 21:40Z)
- O `autores.patch` foi aplicado sobre b1b2d9e sem nenhuma alteração (commit 3840cba). O index.html resultante é o mesmo blob do pacote, 9f940f8.
- `testes/joana-rapida/testar-autores.cjs`: 12 verificações OK. Rodei com o Node 22 deste ambiente; o pacote pede Node 24.
- **Correção de 1 caractere:** o patch abre a linha `.m .q img{height:16px}` com um apóstrofo solto.
  - No navegador, isso derruba essa regra e a seguinte (`.marca-autor`). O símbolo aparecia com 300×370 px, que é o tamanho natural do PNG.
  - Sem o apóstrofo, o símbolo fica com 20×22 px e o do SOLUTIONS com 16 px.
- **O que muda na tela:**
  - "PEDIDO" vira o primeiro nome do perfil ou do login (na demonstração, "Renato");
  - o símbolo do Solutions aparece ao lado do nome da pessoa e da Joana ("Joana · Coordenação");
  - o aviso técnico "Registrado…" fica oculto (`hidden`), mas continua no fio para a conversa e a medição;
  - o protocolo some do topo do cartão e continua em `data-protocolo`;
  - o exemplo automático do Motor saiu da demonstração.
- **Histórico:** usa `autor_nome` ou `autor_id` do servidor. Sem esses campos, mostra "Autor não identificado" e nunca deduz o autor a partir de quem está lendo.
- **Dependência do backend (não é do D7):**
  - `public.mensagens` ainda não tem autor; os novos envios precisam registrar o autor autenticado pelo servidor e o nome de exibição;
  - as rotas de histórico precisam entregar `autor_nome`;
  - a consulta REST precisa ser atualizada quando a coluna existir.
- **Testes:** V-02 na prévia; J-04 e o F-1 do parecer ajustados ao novo cabeçalho.

## PR 19 · ajuste final da conversa e painel de monitoramento (Renato via Joana, 21/12 22:08Z)
Três commits, nesta ordem:
1. **Conversa 1.0.2 do D5**, aplicada sem alteração (solutions-tests `ba608ec`, `integracao-d7/conversa-1.0.2-sobre-pr19.patch`). Corrige P19-1 (cada resposta definitiva com a própria bolha), P19-2 (rolagem) e P19-3 (leitura rápida por mais 30 s). O D7 não mexe no componente.
2. **Painel "Comunicação da Joana" do D6** (`claude/d6-monitoramento-joana` `82309e9`): a pasta `aprovacao-visual/comunicacao/` byte a byte (SHA256SUMS confere) e a linha do patch no index.html. Testes do D6 sobre este ramo: 51/51.
3. **Joana rápida 1.2.0** (D7):
   - **Conversa limpa**, ligada por `data-conversa-limpa="1"` na linha de `estudio-joana-rapida.js`. É só CSS sobre o que o D5 desenha. Saem da conversa: o quadro de acompanhamento, o cronômetro e os tempos, os passos técnicos, o protocolo e o "Estado desconhecido" da caixa de envio. Ficam: nomes e símbolo, cores aprovadas, "Joana está digitando…" só com evidência (análise ou trecho gravado pela Joana; o recebimento técnico não conta), "Sem conexão com a Joana · Tentar agora" e "Não enviada · Reenviar agora".
   - **Medições** continuam todas (sessionStorage `sol_medicao_joana_v1` e o evento `estudio:joana-medida`) e aparecem no painel do D6, que separa servidor e tela.
   - **C-5 do D8 / P19-5 do D5**: cada mensagem tem a sua resposta e a sua medição. O vínculo segue as regras do D6: `responde_a` → `acompanhamento.resposta` (só se uma mensagem aponta) → ordem (só uma mensagem à espera). Fora disso, nenhuma resposta é atribuída e não há medição. O momento em que cada resposta ficou visível é guardado por resposta, então a medição fica certa mesmo fora de ordem.
   - Voltar ao visual anterior: tirar `data-conversa-limpa="1"`. Tirar o painel: tirar a linha do D6.

Testes: `node --test --test-concurrency=1 testes/joana-rapida/conversa-limpa.test.mjs` (L-01..L-05; `FOTOS=<pasta>` grava os PNGs).

Dependências do backend (não são do D7):
- D4: projetar `responde_a` na resposta em `_para_tela`. Sem ele, duas mensagens seguidas no HML de hoje (D4 v4) ficam "vínculo não comprovado" e não são medidas.
- D1: gravar `responde_a = seq` na resposta (C-1/C-3 do D8). D4: C-3b (a resposta fecha só a própria mensagem).
- Autoria no histórico: `autor_nome`/`autor_id` em `public.mensagens` e nas rotas de histórico (já informado).
- Histórico único entre Galaxy Tab e Dell: a medição fica no aparelho; unificar exige gravar a medição no servidor (limite já descrito pelo D6).

Achado para o D5 (P19-8): ao recarregar a página, a linha "Não enviada · Reenviar agora" é desenhada antes de o Estúdio redesenhar o fio e some. O texto continua na caixa e "Enviar à Joana" reenvia sem duplicar. A C-7 do D8 (reenvio automático, `c4fa4e3`) ainda não foi trazida: não estava nesta ordem.

## PR 19 · consolidação final (Renato via Joana, 21/12 23:08Z)
- **Painel do D6 1.2.0** (`9886dfd`): a pasta foi trazida byte a byte e a linha nova do patch entrou no index (`data-conversa-limpa="1"` também no D6). Testes do D6: 57/57.
- **C-7 de anexos do D8** (`c4fa4e3`): o encaixe foi trazido byte a byte; o J-00 confere esse commit.
  - O index trata `sol-canal-joana:reenvio`: a mensagem volta ao fio do projeto em que foi escrita, a caixa é limpa e o registro oculto liga o protocolo à conversa do D5.
  - Mensagem com anexo, depois de fechar ou atualizar a página, não sai sem o arquivo: a faixa do encaixe pede para anexar de novo.
  - Teste: L-06.
- **Suíte do D5 (1.0.2)**: `testes/joana-rapida/d5-cobertura.sh`.
  - Sem a camada visual, 11/11: o componente é o mesmo.
  - Com a conversa limpa, falham só C-03, C-04, C-06, C-07, C-10 e C-11. Eles exigem o quadro ou o tempo visível, que agora fica oculto por decisão do Renato.
  - O que a pessoa vê fica coberto por L-01..L-06.
- **L-01 com o D6 1.2.0**: sem `responde_a` (a rota de hoje), uma mensagem só à espera aparece no painel como "estimada por ordem", fora da meta oficial. Com `responde_a`, ela é "comprovada" e conta na meta (L-04).
- **Botão "+ Nova"**: aguardando o pacote Nova-Conversa.zip. Ele não chegou aos arquivos do projeto nem aos ramos.

## PR 19 · botão "+ Nova" com a Joana (Renato via Joana, 21/12 23:46Z)
- **Causa.** `novaConversa()` limpava a tela, mas o adaptador do D4 continuava lembrando o protocolo aberto em `localStorage` `sol_joana:joana_conversa:<pessoa>:<projeto>`. Por isso a mensagem seguinte caía no protocolo anterior.
- **Correção** (só no index.html; D4, D5, D6 e D8 sem mudança):
  - "+ Nova" desvincula só essa chave, da pessoa e do projeto atuais.
  - Ficam intactos: o histórico no servidor, as conversas de outras pessoas e projetos, as chaves de idempotência `joana_chave:*`, os anexos e a fila C-7.
- **Bloqueios.** A troca é recusada, com um aviso, quando há:
  - envio em andamento;
  - resposta da Joana ainda chegando (até 2 min, `EstudioJoanaRapida.aguardando()`);
  - texto ou anexo na caixa;
  - rascunho da aprovação visual;
  - mensagem guardada para reenvio.
- **Abas.** Cada aba guarda em `sessionStorage` a conversa em que está (protocolo, ou "nova") e reaplica essa conversa antes de cada envio. Assim, duas abas não se misturam.
  - Limite: uma janela de milissegundos entre o envio de uma aba e o de outra, enquanto um anexo sobe.
- **Conversa anterior.** O que chegar dos protocolos deixados para trás fica oculto no fio novo daquela tela. Ao abrir o projeto de novo ou recarregar a página, o histórico volta inteiro.
- **Teste:** `testes/joana-rapida/nova-conversa.test.mjs`, N-01..N-07: A, depois B diferente de A, continuidade em B, o mesmo print fictício (mesmo SHA-256) em A e em B, recusas, duas abas e volta ao histórico.
