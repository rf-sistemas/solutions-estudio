# Demanda nº 20 · Complemento de compatibilidade (D4) — deltas D1 5e13325, D6 1922bd5/a8471a0, D8 d65ff96 contra fec52f9

Escopo: **só os deltas** dessas três versões contra a entrega fec52f9. Reaproveitadas todas as evidências anteriores (rodadas d4/d4v16,
contraprovas L01–L15 do D5, mutações 66/66 de fec52f9). Nenhum arquivo dos demais agentes foi alterado: o código deles é lido por
`git show <commit>:<arquivo>` num diretório temporário. Sem implantação, ativação, credencial ou despesa.

## 1. Patch MCP × nova v16 do D1 (5e13325, ramo `claude/d1-v16-prot`)
- Delta 5e13325 sobre e68da73 (224829a + 5e13325): só `supabase/functions/mcp-estudio-v21/index.ts` (PROT-1/PROT-2: `registrarPassoProtegido`,
  chave `MCP_CENTRAL_PROXIMO_PASSO`) e o novo `protecao-passo.ts`. **SQL idêntico** a e68da73 (`git diff --quiet e68da73 5e13325 -- '*.sql'`).
- O patch antigo `mcp/integracao-mcp-v16.patch` **não aplica** em 5e13325: o contexto do 1º trecho (linha de import da proteção) mudou.
- Novo `mcp/integracao-mcp-v16-5e13325.patch`: `git apply --check` limpo em 5e13325; acrescenta **exatamente as mesmas linhas** do patch
  antigo (1 import + 1 bloco depois de `const pts`, antes de `reg("pts_tarefas"`); a assinatura de `reg` não mudou; nenhum nome de
  ferramenta colide com os do D1. O patch antigo fica para quem ainda usar e68da73.
- Como o SQL não mudou, as rodadas de banco da v16 continuam valendo e foram refeitas sobre 5e13325 (42/42 com e 42/42 sem o gatilho).

## 2. Comunicação com a interface atual do D8 (d65ff96)
- O D8 (`estudio-integrado/COMPATIBILIDADE-V11-D6-D4.md`) declara que o `estudio.joana/1` do D4 prevalece e usará o `criarCliente` do D4
  como está: 1ª mensagem = `enviarPedido`, as seguintes = `enviarMensagem(protocolo)`. A tela ainda roda o canal simulado.
- **X01** (testes/compat.test.mjs): a fila de saída REAL do D8 (`estudio-integrado/cliente-estudio.js` @d65ff96), com `servidor.aplicar`
  entregando "conversar" ao `criarCanalJoanaD4`: sem rede → recarga → esvaziar = **1 pedido**; o print vira anexo conferido pela rota
  (SHA-256 + assinatura de conteúdo) e a 2ª mensagem entra como `mensagem_solicitante`. Passou.
- Diferenças da API v2 que o D8 precisa saber (todas já no contrato 2.0): `retomar` devolve `{ok,resultados,protocolo,status}`;
  `escolherCanal` recebe `protocolo` (não mais `motorAutorizado`, A-3); a chave antiga `joana_pendente` é migrada sozinha.
- Pedidos do D8 ao D4: **anexo por demanda (L8) já entregue em fec52f9** (`enviarAnexo`, `POST /estudio/v1/anexos`, `estudio_anexo`);
  o D8 pode deixar de pôr o hash no texto. `sugestao {titulo,descricao,criterios[]}` estruturada **não foi feita** (fora do escopo
  deste complemento; fica registrada como pendência D4 para decisão do Renato).

## 3. Imagens e áudio do D6 (1922bd5; a8471a0 só documentos/saídas)
- Delta do D6: pasta `captura/`. `captura-core.js` `montarPedido` gera `sol.captura/1` com anexos `{tipo: captura|regiao|marcada|print|
  imagem|audio, nome, hash:"sha256:…", dados: data URL, duracao, largura, altura, origem:{hash_original, regiao}}`, enviado por
  postMessage "pedido". O caminho antigo (aprovação visual, `deMensagemD6`) não mudou e segue coberto por A03/Z01.
- Novo `dePedidoCapturaD6` no adaptador: `audio` → anexo de áudio (duração arredondada para cima, 1–600 s); `marcada`/`regiao` → imagem
  marcada com `hash_original`; o resto → anexo; nome saneado; sem data URL → 422. `enviar` aceita `{d6:{pedido}}`.
- **X02**: o `montarPedido` REAL do D6 (print + recorte marcado + áudio webm de 4,2 s) chega à Joana com 3 anexos, 3 arquivos no Storage
  privado e `estudio_anexo` devolvendo o caminho `<projeto>/<sha256>`. Passou. Assim o "áudio fica no D6" do D8/D6 deixa de ser
  necessário: o áudio é guardado por demanda.
- Tipos de áudio aceitos pela rota (conferidos pelo conteúdo): webm (Chrome/Android), mp4/m4a (Safari/iPad), ogg, wav, mpeg.

## 4. Transcrição de áudio — como ocorre, serviços externos, privacidade e custos
- **O código do D4 não transcreve nada** e não chama nenhum serviço de voz. O campo `transcricao` é **opcional** e só guarda um texto que
  a tela já tenha. Sem ele, a Joana vê o áudio como anexo com metadados (tipo, duração, tamanho) e o arquivo fica no bucket privado.
  Não há Motor pago, API contratada nem custo do lado do D4.
- O único reconhecimento de voz no conjunto é o **ditado do D6** (`previa-integrada/index.html`), que usa `webkitSpeechRecognition`
  (pt-BR) do navegador para preencher a caixa de texto — **não** preenche `transcricao` do áudio gravado.
- O comentário do D6 "sem custo, sem servidor" está **impreciso**: sem custo para o projeto, sim; mas no Chrome a Web Speech API envia o
  áudio aos servidores do Google para reconhecer, e no Edge a um serviço de nuvem da Microsoft, salvo quando o reconhecimento local
  (`processLocally`) é pedido e o navegador o suporta. Fontes:
  - MDN SpeechRecognition: https://developer.mozilla.org/docs/Web/API/SpeechRecognition
  - MDN processLocally: https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally
  - Microsoft Edge: https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api
  - Chromium, reconhecimento no aparelho (Intent to Ship): https://groups.google.com/a/chromium.org/g/blink-dev/c/VNOok2dbmHM
  - Chromium, dados no servidor: https://groups.google.com/a/chromium.org/g/chromium-html5/c/EJl8kE52MyI
- Recomendação (decisão do Renato/D6, não alterei o D6): ditado **desligado por padrão**; se ligado, pedir `processLocally = true` e,
  sem suporte local, avisar a pessoa antes de ditar; nunca ditar dado sensível; não usar o ditado para preencher `transcricao`.
  Transcrição automática do áudio gravado só com serviço contratado e autorizado — hoje **não existe** e não foi criada.

## 5. Ciclo sem o gatilho opcional d4_ordem_unica (como na 1ª homologação)
- `testes/base.sh` agora monta, a partir da v16 (5e13325; e68da73 como reserva), `base16sem` = base + leitura v15 + fila classificada +
  Central segura **sem** `d4_ordem_unica`, e `base16` = `base16sem` + o gatilho. `d4v16`/`d4v16sem` = cada um + a proposta.
- **Z03**: o mesmo ciclo completo (pedido → protocolo → anexos/D6 → Joana → Maestro → impedimento → entrega → correção → devolução;
  Motor só autorizado) sobre `d4v16sem`, conferindo que o gatilho **não existe** antes e depois (a proposta não o recria). Passou.
- Rodada 3 de `rodar.sh`: as suítes de banco (banco, novos, contraprovas) sobre `d4v16sem`: 42/42. A base d4 (51e61a1) também não tem o
  gatilho (Z01). Conclusão: o canal da Joana **não depende** do gatilho; com ele, só se exige `[finalidade: x]` distinta por ordem.

## 6. Roteiro de implantação e reversão
Ver `IMPLANTACAO-E-REVERSAO.md` (consolidado; substitui as seções 0–2 da primeira utilização quanto à ORDEM).

## Evidências
`evidencias/saida-testes.txt` — rodada 1: 70/70 (inclui X01, X02, Z01, Z02, Z03); rodada 2 (d4v16, com gatilho): 42/42; rodada 3 (d4v16sem):
42/42 = **154/154**. `evidencias/saida-ciclo-v16-sem-gatilho.txt` (Z03). Mutações (66/66) e lacunas do D5 reaproveitadas de fec52f9.
