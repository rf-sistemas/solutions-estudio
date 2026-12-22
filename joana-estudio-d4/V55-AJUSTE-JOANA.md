# v5.5 · Ajuste prioritário da Joana — D4 · Demanda nº 20

Ramo `claude/d4-v55-ajuste-joana`, base v5.4 `c7ad67c` (que fica intocada). Proposta **não aplicada**: só laboratório (Postgres 16
descartável, dados fictícios, sem rede). Sem implantação, merge ou despesas. A tela do D7 não foi alterada (nem nenhum arquivo do D1, D5,
D6, D7 ou D8). Contrato `estudio_joana/4` e guarda do Motor intocados.

Conferido contra:
- **Joana rápida/integral do D1:** `claude/d1-joana-integral-tst` @ `ebefe36` (v1.1 sobre o v1 `5b5eea1`): núcleo `v11/funcao/nucleo.mjs`,
  trava `joana_integral_trava`, recuperação e devolução ao caminho atual.
- **PR 19 do D7:** `claude/d7-joana-rapida-correcao` @ `ee266bf` (Joana rápida 1.1.0, conversa do D5 `estudio-conversa.js` 1.0.1).

## 1. Confirmação técnica só interna

- A confirmação (entrega 2xx do v0.2 ou a op manual `recebimento_confirmar`) **não grava mais mensagem na conversa**. Fica só no registro
  interno: `recebimento.confirmado_em` + `confirmacao_origem` (`v0.2` ou `manual`), linha protegida (não muda, não se apaga).
- O solicitante vê só o **estado** da mensagem dele (`acompanhamento.estado`: enviada → recebida tecnicamente → respondida/tratada).
- Banco que já rodou a v5.3/v5.4 com o evento antigo na cadeia: o evento fica (auditoria), mas é interno (`_interno`): sai da conversa e do
  adaptador; a Joana (leitura integral) ainda o vê.
- O monitor do D5 continua contando "sem confirmação há mais de 10 min" pelo registro interno.

## 2. Protocolos, registros e auditoria fora das mensagens da Joana

- **Nada é apagado nem reescrito:** a cadeia de eventos, a demanda e a leitura integral (Joana, Maestro, auditoria) guardam o texto original.
- Só a **projeção para o solicitante** (rota e adaptador, que alimentam a tela do D7 e a conversa do D5) tira do texto da Joana:
  - linhas técnicas inteiras: `ENTREGA:`, `PARECER:`, `SESSÃO:`, `PROTOCOLO:`, `REGISTRO:`, `AUDITORIA:`, `EVENTO:`, `IDEM:`, `HASH:`,
    `SHA256:`, `COMMIT:`, `RAMO:`, `SELO:`, `RECIBO:`, `ASSINATURA:`;
  - "protocolo DEM-…" e o próprio `DEM-…`; hashes e commits (40 ou 64 hex); ids de evento (`evt_…`) e de idempotência (`abc-<24 hex>`).
  - Texto só técnico vira "Mensagem registrada." (a mensagem não some). O campo `texto_ajustado: true` marca o que foi limpo.
- "Pedido encaminhado ao Maestro como tarefa X." aparece como "Pedido encaminhado à equipe."; a entrega deixou de mostrar o commit
  ("Entrega registrada. Confira…"). Tarefa e commit continuam nos campos e na cadeia.

## 3. Recuperação de mensagens com anexos

- **Achado (corrigido):** o mesmo arquivo (mesmo SHA-256) enviado de novo noutra mensagem do mesmo pedido era guardado uma vez só (chave
  `protocolo + sha256` da v4) e a 2ª mensagem ficava **sem o anexo** — a Joana recebia a mensagem sem a imagem. É o caso do JR-05 do PR 19.
  - Agora cada mensagem tem o seu vínculo (`estudio_joana.anexos_mensagens`, só inclusão, com chave estrangeira para o arquivo do próprio
    pedido). O arquivo continua guardado uma vez; `anexos.seq_evento` continua sendo a 1ª mensagem (como na v4). Carga inicial preenche
    os vínculos que já existem.
- **Achado (corrigido):** o mesmo texto com OUTRO anexo em menos de 2 min era tratado como "provável duplicata" e a 2ª imagem ficava de
  fora. Agora só é duplicata com o mesmo texto **e** os mesmos anexos.
- Validado: mensagem com anexo entregue e esquecida → `recebimento_recuperar` → volta à caixa **com o anexo**, o contexto mostra o anexo nas
  duas mensagens e o arquivo continua localizável pelo mesmo SHA-256.

## 4. Compatibilidade com a Joana rápida do D1 e o PR 19 do D7

- **Achado (corrigido do lado do D4):** na v5.x, `responder` exige o login MCP de papel `joana` (CV-2). A Joana integral do D1 chama a
  porta **sem** login MCP: na v5 ela seria recusada (403). Agora a porta aceita a Joana integral só quando a trava DELA segura aquela
  mensagem agora (`joana_memoria.chamadas`: trava vigente, não concluída, não devolvida — a trava só se pega com o segredo do Vault) e com o
  idem que o núcleo do D1 calcula para ela (`jin-` + sha256(`protocolo|seq`)). A resposta fica ligada à mensagem (`responde_a`).
  Resposta atrasada, depois de a mensagem ser devolvida ao ChatGPT ou com a trava vencida, é recusada. O D4 só LÊ `joana_memoria`.
- Testado com o **núcleo real do D1** (`nucleo.mjs` de `ebefe36`, lido por `git show`, sem mudança) chamando a porta real.
- PR 19: o estado da conversa do D5 (`estudio-conversa.js` 1.0.1 real do PR, num vm) sobre a conversa projetada pelo canal:
  enviada → concluída (a resposta da integral é a definitiva), sem passo "recebida" automático; a nova mensagem no mesmo protocolo volta a
  "enviada" (CJ-6). O filtro CJ-4 da tela do D7 não tem nada a esconder: o canal não manda recebimento, trecho nem confirmação.

## 5. Nenhuma mensagem perdida ou respondida duas vezes

- **Achado (corrigido):** uma resposta dava como respondidas TODAS as mensagens anteriores a ela na cadeia. A mensagem que chegava
  **enquanto** a resposta anterior era escrita (Joana integral em streaming, ou comentário importado depois) ficava "respondida" sem
  resposta e se perdia. Agora:
  - com `responde_a` (MCP, recebedor, Joana integral): a resposta encerra **só aquela mensagem** (complemento C-3c, abaixo; na
    primeira entrega `375f6f1` cobria o fio até ela);
  - sem `responde_a` (comentário importado, porta antiga): só o que chegou até a hora de **origem** da resposta.
- **Duas respostas à mesma mensagem:** com `responde_a` a 2ª devolve a 1ª (`ja_respondida`, nada gravado); sem `responde_a` e sem nenhuma
  mensagem pendente no pedido = **409** (nada gravado). Mensagem por iniciativa da Joana, de propósito: `avulsa = true` (também no MCP).
- Para o D1: `estudio_joana.mensagem_respondida(protocolo, seq)` responde por mensagem, pela linha do recebimento.

## Complemento C-3c (22/12) · resposta vinculada encerra só a mensagem correspondente

Ramo `claude/d4-v55-c3c`, base `375f6f1` (que fica intocada como a entrega da v5.5).

- **O que estava errado em `375f6f1`:** com `responde_a`, a condição `evento <= responde_a` também encerrava as mensagens ANTERIORES.
  Respondida a 2ª antes da 1ª (fora de ordem, ou a 1ª caiu no meio), a 1ª ficava "respondida" sem resposta e saía da recuperação.
- **Correção (uma linha, no gatilho `_recebimento_evento`):** `evento = responde_a`. Uma resposta vinculada encerra exclusivamente a
  mensagem dela. Sem `responde_a` (comentário importado, porta antiga) a regra não mudou: o que chegou até a hora de origem da resposta.
  É a proposta C-3c do próprio D1 (`v13/propostas-d4/C3c-d4-resposta-so-da-mensagem.sql`), com o mesmo efeito.
- Os demais ajustes aprovados da v5.5 ficam como estão (itens 1 a 5, 409 sem pendente, `avulsa`, `mensagem_respondida`, anexos por mensagem).

**Validação com a v1.5 do D1 (`2220afa`, Joana integral):**
- Suíte do próprio D1 (`v15/testes/v15.test.mjs` + `cenarios-v15.test.mjs`), no banco que o `v15/bin/banco-d455.sh` dele monta sobre este
  SQL, alvos `v55` e `v55ordem`. Como está no D1, 21/23: as duas falhas (fora de ordem e recuperação) são asserções que o D1 escreveu
  para o comportamento ANTIGO do v5.5 (`PORMSG` só no alvo v4). Com a expectativa por mensagem (`PORMSG = true`, a mesma que o D1 já usa no
  v4; cópia local, nada alterado no D1): cenários 14/14 nos dois alvos, e o `v15.test.mjs` 9/9.
- Testes do D4 com o núcleo REAL da v1.5 (`v15/funcao/nucleo.mjs` por `git show`), em `testes/v55.test.mjs`:
  A09 fora de ordem, A10 três consecutivas (ordem 2, 3, 1), A11 simultâneas (processos paralelos, a 1ª chamada duas vezes, outra
  pessoa junto), A12 recuperação (trava vencida, só a 1ª volta, sem duplicar), A13 reenvio do mesmo anexo (vínculo por mensagem, a
  recuperada volta com o anexo dela).
- Contraprova: os mesmos testes no SQL de `375f6f1` falham em A09, A10, A12 e A13 (A11 passa nos dois: com as três respondidas ao mesmo
  tempo, o resultado final não muda; o que ele prova é a ausência de duplicidade).
- Limite: o banco de laboratório do D1 precisa de `v11/apoio-implantado.sql` e `implantado-*.sql`, que só existem no repositório de
  testes (`solutions-tests` `9861c06`, `homologacao/joana-integral/v11`); foram lidos de lá, sem alteração.

## Achados para outros (nada alterado)

- **D1 (Joana integral v1.1):** `joana_memoria._respondida` considera respondida qualquer mensagem que tenha uma `resposta_joana` depois
  dela. A mensagem que chega durante a resposta anterior fica como atendida: a trava conclui sem responder e o `_integral_cuida` impede o
  v0.2 de mandá-la ao ChatGPT. A caixa do D4 continua com ela pendente (não se perde do lado do canal), mas o caminho do D1 a pula.
  Sugestão: trocar por `estudio_joana.mensagem_respondida(protocolo, seq)`.
- **D1 (v0.2 `mensagem`):** conta anexos por `anexos.seq_evento = seq`; a 2ª mensagem com o mesmo arquivo mostra 0. Sugestão: contar por
  `estudio_joana.anexos_mensagens`.
- **D5/D7 (conversa):** a regra "1ª resposta definitiva depois da minha mensagem" pode tomar a resposta à mensagem anterior como a da
  nova, se ela chegar depois. A conversa agora traz, em cada resposta, `responde_a` (a mensagem a que ela responde, quando se sabe); a tela pode usar quando quiser.
- **D7 (sugestão sem alteração):** com a confirmação fora da conversa, o passo "Recebimento confirmado" do cartão do D5 só aparece se a
  tela ler `acompanhamento.estado` da mensagem.

## Evolução e volta

- Só novidades vazias: tabela `anexos_mensagens` (carga com os vínculos já existentes) e coluna `recebimento.confirmacao_origem`.
- A volta v5→v4 (`sql/d4_joana_estudio_volta_v5_para_v4.sql`, v4 byte a byte, sha256 `604090d1…`) também tira `_texto_sem_registro`,
  `_joana_integral_atende` e `mensagem_respondida`; tabelas e colunas ficam.

## Evidências

Complemento C-3c: `evidencias/saida-testes-c3c.txt` (bateria 175 + 86 + 86), `saida-d1-v15-c3c.txt` (suíte do D1), `saida-tsc-c3c.txt`,
`saida-mutacoes-c3c.txt` (S186 reapontado; S197–S200 novos: voltar a `<=`, `true`, `false` ou `>=`).

Entrega v5.5 (`375f6f1`):

- `testes/v55.test.mjs` A01–A08 (um teste por item, com os originais do D1 e do D7 lidos por `git show`).
- Bateria completa: 170 (d4) + 86 (d4v16) + 86 (d4v16sem), nenhuma falha (`evidencias/saida-testes-v55.txt`).
- tsc estrito sem erro (`evidencias/saida-tsc-v55.txt`).
- Mutações: 271/271 mortas (26 novas S171–S196; S164, S165, S167, S30, S46, S93, S109 reapontadas ao código novo), controles C00–C07
  vivos (`evidencias/saida-mutacoes-v55.txt`).
- Testes antigos ajustados ao novo comportamento (e só nisso): R11, V03 (confirmação fora da conversa), T03 da 3ª missão (entrega sem
  commit no texto), T01/T02 da v5.4.
