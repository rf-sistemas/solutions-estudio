# Contrato de integração `estudio.joana/2` · versão 2.2.0 (2ª missão, itens 5, 6 e 7; 3ª missão; v4: banco `estudio_joana/4`)

> **v4 (segurança final, D3 966e5eb / D5 1dacd07):** a API da tela e do D8 NÃO mudou. Mudou:
> - banco `estudio_joana/4` (a guarda recusa a v3);
> - a rota recebe `cadastro` injetado (`criarConferenciaCadastro(rpc)`; sem ele, 503);
> - cadastro e ciência só com corpo `ESTUDIO-CADASTRO/1` assinado;
> - `PARECER:` só vale ligado (V-1);
> - o adaptador aceita a mensagem do D6 no formato `{mensagem, texto, imagem, audio, duracao, hash_marcada}` e recusa com 422 o que não lê (G-3);
> - o adaptador confere o `hash_marcada` do D6 (texto do data URL) e o SHA-256 dos bytes com o servidor (G-10).
>
> Guarda do Motor: `continuar` guardado (N-1); limites pelo corpo assinado (N-2); o mesmo `uso` não repete (G-5, 409). Detalhes em `SEGURANCA-FINAL-CANAL.md`.

> **3ª missão (parecer D3 0281c11):** a API da tela e do D8 NÃO mudou. Mudou o que está marcado com **[v3]** abaixo: cadastro individual,
> situação `em_revisao`/`aprovado`, texto padronizado ao solicitante, anexo por dono, ciência para a Joana e guarda do Motor com passkey conferida.

Para: **D8** (`claude/d8-estudio-integral` @**2bace24**, contrato visual `sol.canal-joana/1`), **D6** (`claude/d6-aprovacao-visual` @**e94c52e**, pacote `sol.aprovacao-visual/1`), **D7** (painéis integrados na SOL v11, `main` @**418354e**, 9e17175) e **D1** (candidata v16 `claude/d1-v16-candidata` @**e68da73**).
De: D4. **Nenhum arquivo desses ramos foi alterado.** A interface do D8 não foi desenvolvida aqui: o D4 entrega o adaptador que entra no lugar do `simJoana` do D8, com a forma que o próprio D8 fixou.
Substitui a versão 1.0 (c047563). Mudanças: anexos/imagem marcada/áudio, trabalho do D8 (A-14), membros por projeto com papel (A-6), Motor pago por autorização individual e limitada (A-2/A-3), vínculo explícito tarefa↔pedido (A-1), `desde` inválido = 422 (A-10), fila de pendentes no aparelho (A-8).

## 1. Adaptador do D8 — `adaptador/canal-joana-d4.mjs` (`sol.canal-joana/1`)

```js
import { criarCliente } from "./nucleo/cliente-estudio.mjs";
import { criarCanalJoanaD4 } from "./adaptador/canal-joana-d4.mjs";
const cliente = criarCliente({ chamar, guarda, aleatorio });          // chamar = fetch na rota do Estúdio com a sessão da pessoa
const canal = criarCanalJoanaD4({ cliente, guarda, lerAnexo: async (sha256) => base64DoIndexedDB(sha256) });
// no lugar de CanalJoana.JoanaSimulada: canal.estado(), canal.enviar(m), canal.novidades(q)  (+ canal.ligarTrabalho)
```

| Função do D8 | O que o D4 faz |
|---|---|
| `estado()` | `"assincrono"` quando a rota responde; `"indisponivel"` sem rede/sessão. **Nunca `"ao_vivo"`** (caminho A). |
| `enviar({projeto, pessoa, texto, anexos, chave})` | 1ª mensagem da pessoa no projeto → **pedido** (demanda + protocolo `DEM-AAAAMMDD-XXXXXXXX`); as seguintes → **mensagens** desse protocolo. `pedido_id` e `idem` = SHA-256 de `sol.canal-joana/1 · pessoa · projeto · chave`: **a mesma chave nunca gera duas mensagens**, nem em outra aba. Sem rede: erro com `offline:true` (a fila do D8 guarda e reenvia). 1ª mensagem com menos de 10 caracteres: erro 422. |
| `novidades({projeto, pessoa, desde})` | respostas da Joana e retornos do Maestro/revisão (andamento, entrega, impedimento, correção) como `{id:"DEM-…#seq", de:"joana", texto, em, protocolo, tipo}`; nunca o que a própria pessoa escreveu nem eventos internos. `desde` = hora ISO. |
| `ligarTrabalho({projeto, pessoa, trabalho})` (extra) | "Transformar em demanda" no D8 → liga o id do trabalho (`AGD-20261221-0001`) ao protocolo aberto (A-14). Um para um. |

**Dois identificadores, papéis diferentes (A-14):** `DEM-AAAAMMDD-XXXXXXXX` é o protocolo do **canal Joana** (demanda no registro); `AGD-AAAAMMDD-NNNN` é o **trabalho** no núcleo do D8. A ligação é o campo `trabalho` do pedido, nunca o prefixo.

**Anexos do D8** (`{nome, tipo, tamanho, sha256, print?}`): o adaptador lê o conteúdo do aparelho (`lerAnexo`), sobe por `POST /estudio/v1/anexos` e exige que o SHA-256 calculado pelo servidor seja o mesmo do D8 (senão, nada é enviado). Tipos: png, jpeg, webp, gif, pdf, texto e áudio (webm, ogg, mp4, mpeg, wav); 25 MB por arquivo, 10 por mensagem.

## 2. D6 — imagem marcada e áudio (item 7)

`deMensagemD6(mensagem, pacote, {transcricao})` transforma uma mensagem da conversa do D6 (`{id, autor, texto, envio, versao, audio}`) em texto + anexos; `canal.enviar({…, d6: {mensagem, pacote, transcricao}})` envia. O pacote precisa ser gerado **com imagens** (`pacoteIntegracao(comImagens)`); com `ref:` o adaptador recusa.

| Do D6 | No canal Joana |
|---|---|
| `envio` (PNG marcado, `hash_original`) | anexo `origem:"imagem_marcada"`, com `hash_original` (o hash do D6 sem o prefixo `sha256:`; no D6 ele é calculado sobre o data URL) |
| `audio` (`data:audio/…`, `duracao`) | anexo `origem:"audio"`, `duracao_s` (1–600), `transcricao` do reconhecimento de voz **do navegador** (opcional, sem custo) |
| decisão `solicitar_ajustes`/`rejeitar` | `pedirCorrecao(protocolo, nota)` (o `adaptador-d8.js` do D6 continua indo ao D8; este caminho é para o pedido do canal Joana) |
| decisão `aprovar` | `enviarMensagem(protocolo, "[TESTE HUMANO] aprovado visualmente …")` — **nunca** aprova nem publica |

A Joana vê a imagem marcada **como imagem** (`estudio_anexo`, conferida pelo SHA-256) e do áudio vê **só a transcrição** (nenhuma transcrição paga, nenhum Motor).
Origem fixa do `postMessage`: o D6 e94c52e já usa origem fixa (T30); o canal Joana não usa `postMessage` (fala com a rota).

## 3. D7 — painéis (SOL v11)

A conversa com a Joana mora no painel de conversa do D7 (mín. 340 px). O componente do D7 não recria nós: texto em digitação, anexos e a fila de pendentes sobrevivem a redimensionar/ocultar. Chaves no aparelho do canal: `joana_pendentes:<projeto>`, `joana_ultimo:<projeto>`, `joana_mensagem:<protocolo>`, `joana_correcao:<protocolo>`, `joana_conversa:<pessoa>:<projeto>`, `joana_chave:<hash>` — não colidem com `sol_paineis_v1:*` (D7), `sol_integrado_*` (D8) nem `sol_*` da SOL.

## 4. Rota HTTP (servidor do Estúdio) — `rota/estudio-joana.ts`

Solicitante **sempre** do login. Campo fora da lista = 422. Nenhuma rota chega ao Motor. Storage privado `estudio-joana/<projeto>/<pessoa>/<sha256>` **[v3, B-1]** (endereçado pelo conteúdo e pelo DONO).

| Método e caminho | Corpo (lista fechada) | Resposta |
|---|---|---|
| `POST /estudio/v1/anexos` | `{projeto, nome, tipo, dados(base64), origem?, duracao_s?, transcricao?, hash_original?}` | `201 {anexo:{sha256, nome, tipo, tamanho, origem…}}` · `403` não é membro (nada gravado) · `413` · `415` conteúdo ≠ tipo declarado · `422` |
| `POST /estudio/v1/pedidos` | `{pedido_id, projeto, texto, trabalho?, anexos?}` | `201 {protocolo, demanda, situacao}` · `200 {ja_existia:true[, provavel_duplicata, aviso]}` · `409` · `403/404/422` |
| `GET /estudio/v1/pedidos?projeto=` | — | `200 {pedidos:[{protocolo, projeto, demanda, trabalho, criado_em, situacao}]}` (só projetos em que a pessoa é membro) |
| `GET /estudio/v1/pedidos/{protocolo}?desde=N` | — | `200 {protocolo, demanda, projeto, trabalho, situacao, motor:{autorizado, restante, expira_em}, tarefas[], eventos[]}` · `422` desde inválido |
| `POST …/{protocolo}/mensagens` · `…/correcoes` | `{idem, texto, anexos?, repetir?}` | `201` · `200 {ja_existia}` · `200 {provavel_duplicata, aviso}` (mesmo texto < 2 min: a tela pergunta e reenvia com `repetir:true`) · `409` |
| `POST …/{protocolo}/trabalho` | `{trabalho}` | `201` · `200` (já ligado) · `409` (outro) |
| `GET …/{protocolo}/anexos/{sha256}` | — | `200 {sha256, nome, tipo, tamanho, origem, …, dados}` conferido pelo SHA-256 · `502` se o arquivo guardado não confere |

Eventos (`eventos[]`, projeção fechada): `{seq, tipo, autor, por, texto, em, ordem?, fase?, tarefa?, commit?, anexos?, restante?, expira_em?}`; `em` = **hora de origem** (A-7). Tipos visíveis ao solicitante: `pedido`, `mensagem_solicitante`, `resposta_joana`, `encaminhado`, `andamento`, `entrega`, `impedimento`, `correcao_solicitada`, `revisao` **[v3]**, `aprovado` **[v3]**, `motor_autorizado`, `motor_uso`, `motor_revogado`. Internos (só a Joana): `vinculo_recusado`, `motor_recusado`.
Situação por precedência: um fato do fluxo (encaminhado, andamento, entrega, impedimento, correção, revisão, aprovação) vence a conversa; entre fatos, vale a hora de origem.
**[v3, M-1, VINCULO/1.1 R-V1]** `entrega` só vem da ordem **executar** cuja conclusão traz a linha `ENTREGA: repo= ramo= commit=<40>` (campo a mais = não é entrega); conclusão sem a linha = `andamento`. Ordem **revisar/auditar** = `revisao` (situação `em_revisao`); a conclusão `PARECER: CORRIGIR ordem= commit= parecer=<repo>@<sha40>/<caminho> sha256=` = `correcao_solicitada` (autor `revisor`, `veredito`), `PARECER: APROVADO …` = `aprovado`. Ordens informar/parar/credencial/controle não entram. O legado `[D3] PARECER/1 reprovado <sha>` continua lido.
**[v3, M-2]** Nos fatos do Maestro e da revisão o solicitante recebe **texto padronizado** (lista fechada: "A equipe registrou um impedimento. A Joana vai avaliar e falar com você.", "Entrega registrada (versão xxxxxxx). Confira e, se precisar, peça correção.", "A entrega está em revisão.", "A revisão aprovou a entrega.", "A revisão pediu correções. A equipe vai ajustar.", e as fases fixas) e `por: "equipe"`; o texto integral fica só para a Joana (`leitor: joana`, caixa).

Mapa para os estados do D8 (`fluxo-core.js`): `recebido`/`aguardando_joana` → `enviada` · `em_conversa` → `em_analise` · `encaminhado` → `pronta_para_ordem` · `andamento fase:emitida` → `ordem_emitida` · `em_execucao` → `em_execucao` · `impedido` → `impedida` · `entregue` → `entregue` · `em_revisao` **[v3]** → `em_revisao` · `aprovado` **[v3]** → `aprovada` · `correcao_solicitada` (revisor) → correção do D3 · (solicitante) → correção do teste humano.

## 5. Membros por projeto (A-5/A-6) — DDL fixada

```sql
create table public.projeto_membros (projeto text not null references public.projetos(id), pessoa uuid not null references auth.users(id),
  papel text not null check (papel in ('dono','coordenacao','desenvolvimento','teste','leitura')), primary key (projeto, pessoa));
```
**[v3, I-3/M-3]** Antes de tudo vale o **cadastro individual** `estudio_joana.acessos(projeto, pessoa, papel)`, feito só pelo Renato (`autorizar_acesso`/`revogar_acesso`): **sem cadastro = 403**, também sem a tabela abaixo. Quem cria a tabela abaixo é o D7/D8 (decisão do Renato); o D4 só lê; com ela, vale também o papel de lá (o mais restritivo). Regras: **criar pedido** = dono, coordenacao, desenvolvimento · **conversar/anexar/corrigir** = + teste · **ler** = + leitura. Conferido em **toda** operação do solicitante (inclusive pedidos antigos). Sem a tabela vale só o cadastro individual. Tabela com outras colunas = `503` controlado "fora do contrato", nunca exceção.

## 6. Joana (MCP) — `mcp/joana-estudio.ts` + `mcp/integracao-mcp-v16-5e13325.patch`

Alvo (complemento): **v16 do D1 5e13325** (`claude/d1-v16-prot`) com `integracao-mcp-v16-5e13325.patch` — mesmas linhas, contexto novo; para e68da73 vale `integracao-mcp-v16.patch`. Antes: **candidata v16 do D1 (e68da73)**; o patch aplica nela (conferido por `git apply --check`) e não toca em nada da v16 (só acrescenta 1 import e 1 bloco). Não aplica em 51e61a1 (a linha de import mudou na v16), de propósito: a base agora é a v16.

| Ferramenta | Faz | Escreve? |
|---|---|---|
| `estudio_caixa` | novidades do Estúdio desde o cursor (pedidos, mensagens, correções, impedimentos, **avisos de tarefa não ligada**) | não |
| `estudio_pedido` | conversa + anexos + tarefas + retornos | não |
| `estudio_responder` | resposta idempotente (idem derivado do texto) | sim |
| `estudio_encaminhar` | cria a tarefa PTS (o mesmo `pts_hml_joana('criar')`) **com o protocolo na descrição** e liga ao pedido (`vincular`); repetida = não cria outra (`nova:true` para uma segunda de propósito). Depois: `ordem_emitir` como hoje | sim |
| `estudio_anexo` | metadados; imagem **como imagem** (conferida pelo SHA-256); áudio → só a transcrição | não |

Nenhuma emite ordem, aciona agente, chama, autoriza ou revoga o Motor. Sem as ferramentas, a Joana ainda trabalha com `demandas`, `comentar_demanda` e `pts_criar_tarefa(demanda=N)` **escrevendo o protocolo na descrição** (sem o protocolo, a tarefa não se liga sozinha — A-1 — e a Joana recebe o aviso na caixa).

## 7. Motor pago (A-2/A-3/A-11) — `motor/guarda-motor.ts`

Regra única: o `estudio-motor` (acao `pedido`) só segue se trouxer `protocolo` DEM-… **e** houver autorização do Renato para **aquele protocolo, projeto e texto exato** cuja **assinatura de passkey a guarda confere** com a chave pública fixada (custódia) **[v3, M-4]**; o uso é consumido (`consumir_motor` com o id da autorização conferida) só depois das chaves e do 409 **[v3, B-2]**. Banco ausente ou fora do contrato `estudio_joana/3` = 503. Sem protocolo: `428`. SOL: `403` (também na SOL v11, cujo `estudio-motor` não contém o `bloqueio_sol.ts` da v10). A marca `autorizacao_motor:"explicita"` não vale mais.
Autorização: `autorizar_motor` com `humano = renato.couto` e `assinatura` WebAuthn `{credencial, autenticador, cliente, assinatura}` sobre o corpo (o banco confere que o desafio é o SHA-256 do corpo; `passkey_conferida` não vale mais) `ESTUDIO-MOTOR-AUTORIZA/2 <protocolo> <projeto> <sha256(texto)> <usos 1–3> <horas 1–24> <em ISO>`, com `em` de no máximo 10 min. Cada uso vira evento `motor_uso` na cadeia SHA-256; o mesmo `uso` (retentativa) não consome de novo; `revogar_motor` corta o restante.
**[v3, I-1]** Implantável: `implantacao/estudio-motor/index.ts` = o `estudio-motor` implantado no HML (59075ff = 418354e = SOL v12 96b1317) + 6 linhas (`guarda-sobre-59075ff.patch`, `conferir.sh`). Os patches antigos (v11/ec0bc55, API v2) foram retirados.
Tela: `escolherCanal({ia, projeto, protocolo})` — Automático e Joana → canal Joana; Motor só com protocolo; SOL pelo PTS.

## 8. Garantias testadas (ver `evidencias/`)
Protocolo único; recarregar, segundo toque, queda de rede, reenvio tardio (apelido) e 12/8 envios simultâneos = 1 demanda; texto com espaços diferentes = o mesmo; só o solicitante membro lê e escreve; tarefa só se liga com mesmo projeto + protocolo; Motor bloqueado por padrão e só com autorização individual, limitada e rastreável; anexos conferidos por SHA-256 e assinatura de conteúdo; cadeia só de inserção; navegador não acessa tabelas nem a função. Tudo também sobre a v16 do D1 (5e13325; SQL idêntico a e68da73), com e sem o gatilho opcional `d4_ordem_unica`. Captura do D6 1922bd5 (`sol.captura/1`) entra por `enviar({d6:{pedido}})` → `dePedidoCapturaD6`.
