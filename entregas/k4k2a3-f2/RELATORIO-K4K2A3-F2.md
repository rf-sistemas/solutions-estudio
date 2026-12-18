# K4K2A3 · F2 e achados do D3 — relatório do D1 (18/12/2026)

**Ramo:** `entrega/k4k2a3-f2` do `rf-sistemas/solutions-estudio`.

**Base:**
- `entrega/k4k2a3-preparo` (ad141c3);
- `entrega/ord-20261218-802lwdaq` (ef7ae54, auditado pelo D3);
- `main` (1e4005f, SOL v8.1 no ar).

**Nada foi aplicado, implantado, publicado ou mesclado.** Também não houve mudança em permissão, canal, Auth ou banco, nem despesa. O banco real só foi lido.

## O que foi feito

| Item da ordem | Entrega | Provas |
|---|---|---|
| 1. Rota F2 | pts-hml **v2.14**, a partir da v2.13 no ar (0011b75). Duas rotas: `POST /pts/v1/painel/pedido-sol` e `GET /pts/v1/painel/sol/{tarefa}` (`pedido_sol.ts`). Detalhes logo abaixo. | Deno 12/12; mutações 14/14 |
| 2. P-2 | `conferirPublicacao` aceita só prova do servidor (detalhes abaixo). `podePublicar` fica **sempre** falso nesta fase (`PUBLICACAO_SOL_LIGADA = false`, sem parâmetro que ligue). | núcleo P10; M6–M8, M14–M18 |
| 2. P-3 | `p3-nota-sol.sql` (**proposta, não aplicada**): no projeto sol, um agente só grava em tarefa em que é executor ou revisor. Orquestrador e humano seguem como hoje; teste e iap não mudam. Tem volta. | PG16 10/10; mutações 4/4 |
| 2. P-4 | Falha fechada (detalhes abaixo). | P11, P12; M19–M23, M30 |
| 2. P-5 | Entrega conferida e caminhos sensíveis marcados (detalhes abaixo). | P13, P14; M24–M27 |
| 2. P-9 | Mutações **versionadas** (`mutacoes.sh` + listas JSON); D18 morta (P12). | 31/31 no núcleo |
| (P-7, P-10) | Proposta em JS igual ao SQL; `pedido_id` validado (≤ 75 caracteres na chave). | P15, P16 |
| 3. Tela | **SOL v8.2, preparada e não publicada** (detalhes abaixo). | Chrome 9/9; conta 29/29; imagens 01–02 |
| 4. Motor pago | `estudio-motor` recusa sol (403) em três pontos: no pedido, antes da IA e do banco; na retomada de um pedido antigo; na aprovação, antes do merge (`bloqueio_sol.ts`). | Deno 2/2; mutações 3/3 + 4/4 |
| 5. Reprodutibilidade | Detalhes abaixo. | — |

**Rota F2 em detalhe:**
- `POST /pts/v1/painel/pedido-sol`:
  - exige o login do painel e aceita só o Renato;
  - aceita uma lista fechada de campos;
  - monta o envelope pelo núcleo e sela com o **servidor** (emissor `solutions-estudio`), conferido pelo mesmo caminho do registro;
  - o id da tarefa é **determinístico** pelo `pedido_id`: repetir ou mandar em rajada gera **1** tarefa; outro texto com o mesmo `pedido_id` dá 409;
  - outros projetos são recusados e ficam intactos.
- `GET /pts/v1/painel/sol/{tarefa}`:
  - mostra só o projeto sol;
  - a entrega precisa ser do executor e é reconferida no GitHub pelo servidor;
  - o parecer só vale se vier do `d3-hml`;
  - a publicação aparece sempre bloqueada.

**P-2 em detalhe.** `conferirPublicacao` só aceita:
- commit de 40 hex e ramo `entrega/ord-*`;
- ponta do ramo **lida no GitHub pelo servidor**;
- parecer **gravado no registro** pelo `d3-hml`;
- passkey **verificada pelo servidor** e amarrada ao mesmo commit.

**P-4 em detalhe:**
- `ativo` precisa ser exatamente `true`;
- a lista de ações é fechada e conferida primeiro;
- nível desconhecido ou ausente é recusado;
- `entregar` exige ramo, ordem, ator e nível;
- revisor tem de ser `revisor-auto`; executor tem de ser agente.

**P-5 em detalhe:**
- `commit_remoto` é obrigatório e precisa ser igual ao commit;
- `testes.total` precisa ser pelo menos 1;
- caminho com `..` ou absoluto é recusado;
- arquivos em `.github/`, `supabase/functions/`, `supabase/procedimentos/`, `protocolo/`, `ponte/` e `custodia/` levam a entrega para **auditoria de segurança**.

**Tela SOL v8.2 em detalhe:**
- pedido no projeto SOL vai à rota F2, nunca ao Motor;
- reenvio depois de falha usa o mesmo `pedido_id`;
- a aba Prévia mostra estado real, evidências, entrega e "o que falta";
- o botão de publicar fica travado, mesmo que o servidor diga `pode: true`;
- texto que vem do servidor é escapado;
- o projeto MR segue igual.

**Reprodutibilidade em detalhe:**
- `rodar-tudo.sh`: versões fixas (Deno 2.9.9, supabase-js 2.120.0), confere as ferramentas e falha alto se faltar alguma; roda as 15 etapas.
- Os SQL v4–v5.10 e o `ORDEM.txt` foram trazidos da 0011b75, com os mesmos blobs do que está no ar. Antes, a suíte da janela2 não montava a base a partir do main; agora monta (54/54).
- O caminho do Playwright e o SDK da tela de conta passaram a ser configuráveis.

## Impedimentos (dependem de outra pessoa; não contornados)
| Id | Situação |
|---|---|
| I1 | Aplicar `proposta-escopo-sol.sql`: decisão do Renato, com a C1 (volta de emergência pronta em ad141c3). |
| I3/C4 | **Aprovação com passkey amarrada ao commit, verificada no servidor, ainda não existe para SOL.** O botão fica travado e o servidor recusa. Ligar exige nova entrega auditada. |
| I4/C2 | Contraprovas reais de escopo e quantidade: roteiro pronto, falta a janela do Renato. |
| I5 | G-2b (7d6fd14) em auditoria no D3. Nada aqui depende disso. |
| I6/C6 | O `solutions-tests` main ainda roda sem pipefail, e o I-0b não foi aplicado. O "verde" desse CI não serve de evidência. |
| **I7 (novo)** | O emissor do D3 (`d3-hml`) só tem o projeto **teste**. Para o parecer valer numa tarefa sol, o `d3-hml` precisa de `sol`, como na proposta de escopo. É decisão do Renato. |
| I8 | Implantar a pts-hml v2.14, o estudio-motor e publicar a SOL v8.2 depende do parecer do D3 e do aceite do Renato. |

## Limites conhecidos
- O `deno check` da pts-hml acusa um erro de tipo que **já existe na v2.13** (`sha256` com `Uint8Array`, linha da 0011b75); a v2.14 não acrescenta nenhum. O runtime não confere tipos.
- O `deno check` do `estudio-motor` não roda daqui, porque o `esm.sh` está bloqueado pela rede da sessão. O módulo da trava e a ordem das chamadas foram testados.
- O registro dos testes da rota é **em memória**, copiando as regras de `criar_tarefa`. O selo, o schema e o canônico são os reais.

## Volta
- Servidor: reimplantar a pts-hml v2.13 (0011b75) e o estudio-motor anterior.
- Tela: publicar a v8.1 (a693dc8).
- SQL do P-3: `p3-nota-sol-volta.sql`.
- Nada disso foi aplicado.

## Acréscimo 18/12 (tarde) — C4, I7 e tela v10 (ordem 12:13, itens paralelos)

**C4 — aprovação SOL presa ao commit, com a passkey do Renato (servidor).** Rota `POST /pts/v1/painel/sol/{tarefa}/aprovacao`.
Corpo assinado `PTS-SOL-APROV/1` = {tarefa, ramo, commit, em}; a passkey (WebAuthn ES256) é conferida contra a chave fixada no
GitHub (`custodia.ts`). Recusa: quem não é o Renato (403), campos extras (422), commit fora de 40 hex, `em` fora de 10 min,
entrega não conferida (409), commit ≠ entrega (409), sem parecer aprovado do D3 do MESMO commit (409), passkey inválida (403).
Gravada como nota humana do painel; a `situacao` RE-CONFERE a assinatura a cada leitura (não confia no gravado).
Aprovar ≠ publicar: `PUBLICACAO_SOL_LIGADA = false` continua. Testes 6/6; mutações 9/9 (C9 "entrega não conferida" é
equivalente — a conferência do parecer do mesmo commit já a cobre; retirada da lista e anotada aqui).

**I7 — D3 auditar o SOL (PROPOSTA, NÃO APLICADA).** `proposta-escopo-d3-sol.sql`: d3-hml {teste}→{teste,sol}; recusa sem P-3,
d3-hml expirado/inativo, com poderes ou agentes inesperados; não mexe na validade. Volta: `volta-escopo-d3-sol.sql`.
P-3 v2: o auditor (agentes_auditores, pelo próprio emissor) grava o parecer na tarefa sol sem ser executor/revisor.
PG16: 21/21 (Q0–Q9 + I1–I11); mutações P-3 5/5, I7 4/4. A mutação "auditor sem conferir o próprio emissor" sobrevive porque
`registrar_evento` já recusa ator fora do emissor (camada redundante, mantida). ATENÇÃO: d3-hml expira 19/12/2026 23:59 BRT.

**Tela SOL v10** (série inteira, N-1): meta `10`, `SISTEMA.versao: 10`, selo "SOL v10". Botão "Aprovar este commit com a passkey"
só aparece com entrega conferida + parecer D3 aprovado do mesmo commit; publicar segue travado. Tela 12/12 (T10–T12 novos).
Imagem: `imagens/03-sol-v10-aprovar-commit.png`.

**rodar-tudo.sh: 18/18 etapas** (saida-rodar-tudo.txt). Nada aplicado, publicado ou mesclado.

## Delta 18/12 (noite) — I7-1 e C4-1 (parecer D3 68cd933 / a0a3dac). I7 CONTINUA BLOQUEADO até o aceite.

- **I7-1 — só o painel cria tarefa sol.** `p3-nota-sol.sql` v3 ganha o gatilho `tarefa_sol_so_painel`: tarefa do projeto `sol` só é criada (ou passa a ser sol) pelo emissor `solutions-estudio` (rota F2, só o Renato aciona). dev1-claude, revisor-auto e d3-hml só leem e anotam.
  - Leitura real (só SELECT): as 2 tarefas sol existentes são do `solutions-estudio`, então a guarda não afeta nada que já existe.
  - `proposta-escopo-d3-sol.sql` agora recusa sem os DOIS gatilhos do P-3 v3. A volta remove os dois.
  - PG16: I12/I13 (as sondas D3-C1/D3-C2 do D3, que davam 201) agora são recusadas; I14 (o painel cria) passa; I15 e I1b passam.
- **C4-1 — parecer do D3 pelo canal.** O registro grava da nota só texto/para (achado: `dados.parecer` NÃO é guardado). Por isso o parecer viaja na 1ª linha da nota, no formato fixo `[D3] PARECER/1 <aprovado|reprovado> <commit 40 hex>`.
  - `situacaoSol` (pts-hml) lê esse formato com `lerParecerD3`, só de nota do emissor d3-hml e do ator desenvolvedor-3 (colunas do banco).
  - A publicação no canal está em solutions-tests `claude/d1-canal-c` (`publicar-parecer.mjs`).
  - PG16: I16 (d3-hml grava, emissor e ator registrados) e I17 (dev1-claude não grava como desenvolvedor-3) passam. Deno F2-13 passa.
- **Testes:** PG16 28/28; mutações P-3 6/6, I7 5/5, rota F2 15/15. `rodar-tudo.sh` 18/18.
- **Mutações equivalentes retiradas:** "guarda só no insert" (a `tarefa_protegida` já bloqueia mudar o projeto) e "parecer de qualquer tipo de evento" (o registro só guarda texto em nota).
