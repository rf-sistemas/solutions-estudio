# Pacote único da 1ª utilização assistida — canal Joana × Estúdio (D4 · Demanda nº 20 · 3ª missão)

**Nada disto foi executado.** Cada passo é decisão nominal do Renato (I-5), com conferência do D3 depois de cada um.
Escopo da 1ª vez: **só o Renato**, projeto **`teste`**, um pedido pequeno, **Motor pago fora**, **sem o patch novo do MCP**
(a Joana usa o que já tem: `demandas`, `comentar_demanda`, `pts_criar_tarefa` com o protocolo `DEM-…` na descrição), sem D3 na tarefa.
Integridade: `MANIFESTO.sha256` (todos os arquivos do pacote e os que ele usa, por caminho a partir da raiz do repositório);
`bash joana-estudio-d4/pacote-1a-utilizacao/conferir-pacote.sh` confere tudo sem rede e sem alterar nada.

## 1. Conteúdo

| Peça | Arquivo | Achado |
|---|---|---|
| Conferência antes (só SELECT) | `00-conferir-antes.sql` | I-1, I-2, I-4 |
| Projeto `teste` (opcional, decisão do Renato) | `01-projeto-teste.sql` | I-2 |
| SQL do canal v3 (contrato `estudio_joana/3`) e volta | `../sql/d4_joana_estudio.sql`, `../sql/d4_joana_estudio_volta.sql` | I-4, M-1..M-4, B-1, B-3 |
| Bucket privado exclusivo | `03-bucket-privado.sql` | I-4, B-1 |
| Cadastro individual do Renato e ciência (opcional) | `04-cadastro-e-ciencia.sql` | I-3, M-3, B-3 |
| Motor com a guarda, sobre a versão implantada | `../implantacao/estudio-motor/index.ts` (+ `guarda-sobre-59075ff.patch`, `conferir.sh`), `../motor/guarda-motor.ts`, `../../custodia/ordens-core.mjs` | I-1, M-4, B-2 |
| Wrapper da função no HML (formato da versão 8 de hoje) | `wrapper-estudio-motor-hml.ts` | I-1 |
| Rota do Estúdio (hospedagem do D8) | `../rota/estudio-joana.ts` | I-3 |
| Encerramento (só SELECT) | `06-conferir-encerramento.sql` | — |
| Volta do banco | `07-volta-completa.sql` | B-4 |

## 2. Ordem de implantação (item 8: sem indisponibilidade e sem consumo indevido)

Princípio: **o Motor já está ATIVO no HML hoje** (I-1). O risco real é o gasto que pode acontecer ANTES da guarda, não a guarda.
A guarda depende do SQL (consulta `pode_motor`/`consumir_motor` e exige o contrato `estudio_joana/3`); sem o SQL ela **falha fechada (503)**:
nada vai ao Motor. Por isso o SQL vem primeiro (é inerte: ninguém o chama até a guarda e a rota existirem), e a guarda vem logo depois.

| # | Quem | Passo | Conferir antes de seguir | Volta do passo |
|---|---|---|---|---|
| 0 | Renato | `00-conferir-antes.sql`; autorização nominal com o SHA do SQL e o commit da guarda (I-5); parecer do D3 sobre o commit | tudo como esperado | — |
| 0b | Renato | **(opcional, recomendado se quiser parar gasto já)** retirar `anthropic_api_key` do cofre e `ANTHROPIC_API_KEY` do ambiente (alternativa b do I-1) | `pedido` → 400 "faltam as chaves" | recolocar a chave |
| 1 | Renato | `01-projeto-teste.sql`, só se o passo 0 mostrar que `teste` não existe | `teste` ativo | ver o arquivo |
| 2 | Renato | `../sql/d4_joana_estudio.sql` | `select public.estudio_joana('versao')` → `estudio_joana/3`; `conferir_cadeia` → `ok:true, eventos:0` | `07-volta-completa.sql` |
| 3 | Renato | `03-bucket-privado.sql` | `public = false`; 0 políticas | apagar o bucket vazio |
| 4 | Renato | `04-cadastro-e-ciencia.sql` (só o Renato em `teste`) | 1 acesso ativo | `revogar_acesso` |
| 5 | Renato | Implantar `estudio-motor` com `wrapper-estudio-motor-hml.ts` (`<SHA>` = commit conferido) — **só depois do 2** | fumaça abaixo; `autorizacoes_motor` = 0; `public.pedidos` sem novos | manter a guarda (recomendado) ou ver §3 |
| 6 | D8 | Hospedar `rota/estudio-joana.ts` numa função do Estúdio (login → `usuario`; `service_role` → `rpc`; bucket do 3 → `armazem`). Recomendado também exigir `operadores` no anfitrião (defesa em profundidade; o banco já exige o cadastro) | `GET /estudio/v1/pedidos` com a sessão do Renato → 200; outro login → 403 | retirar a rota |
| 7 | D8 | Tela: canal Joana (`criarCanalJoanaD4`), "Automático" → canal Joana (`escolherCanal`) | selo "Joana · resposta agendada" | voltar ao canal simulado |
| 8 | Renato | Teste assistido (§4) e `06-conferir-encerramento.sql` | 0 ao Motor; cadeia ok | — |
| — | — | Patch do MCP (`../mcp/integracao-mcp-v16-5e13325.patch`): **NÃO na 1ª vez** (I-5: mira 5e13325, não homologada; HML na v14) | — | — |

**Fumaça do passo 5** (com a sessão do Renato, sem gastar nada): `abrir` → 200 (inalterado); `pedido` **sem protocolo** → **428**;
`pedido` com `projeto: "sol"` → **403**; `pedido` com protocolo `DEM-…` **sem autorização** → **403**; `custo` → 200 (inalterado).
Se o passo 2 não tiver sido feito ou estiver em outra versão: `pedido` → **503** (falha fechada, nada enviado).

**Por que não há consumo indevido (B-2):** a 1ª etapa da guarda (`conferirMotor`) só lê; o uso só é gasto em `consumirMotor`, depois
das chaves e do 409 "ainda trabalhando", da MESMA autorização cuja passkey foi conferida, logo antes do trabalho pago. E na 1ª vez
não existe autorização nenhuma: a tela de assinatura do Motor (`ESTUDIO-MOTOR-AUTORIZA/2`, passkey do Renato) **não existe** e não é
necessária; o Motor fica bloqueado por desenho.

**Por que não há indisponibilidade:** a guarda só atua em `acao: "pedido"`; `abrir`, `aprovar`, `custo` e a continuação interna seguem
iguais (`implantacao/estudio-motor/conferir.sh`: 59075ff + 6 linhas, nenhuma removida). O bloqueio de `pedido` é o estado desejado
(Motor fora), não uma falha; com o SQL presente, a resposta é 428/403 com motivo, nunca 500.

## 3. Reversão (ordem inversa)

1. Tela e rota (D8): voltar ao canal simulado e retirar a rota. Pendências ficam no aparelho; nada se perde.
2. Guarda do Motor: **manter** (recomendado). Voltar o wrapper para `59075ff` **reabre o Motor sem guarda**: só com a chave da IA
   retirada antes (passo 0b). Se o SQL for revertido com a guarda no ar, `pedido` → 503 (seguro).
3. Cadastro e ciência: `revogar_acesso` / `revogar_ciencia` (fecham na hora).
4. Banco: `07-volta-completa.sql` (exportar a cadeia antes). As linhas de `demandas`/`demanda_eventos` de origem `estudio` ficam (B-4).
5. Bucket: exportar o que deva ficar; apagar vazio (`03-bucket-privado.sql`, fim).
6. Projeto `teste`: arquivar ou apagar (`01-projeto-teste.sql`, fim).

## 4. O teste assistido (≈ 20 min)

| # | Quem | Ação | Esperado |
|---|---|---|---|
| 4.1 | Renato (tela) | Projeto `teste` → pedido curto + print | protocolo `DEM-AAAAMMDD-XXXXXXXX`; demanda em `demandas` (origem `estudio`) |
| 4.2 | Renato | Recarregar e tocar duas vezes; desligar o Wi-Fi, mandar 2ª mensagem, religar | **uma** demanda; a mensagem sai da fila quando a rede volta |
| 4.3 | Joana | `demandas` → `comentar_demanda` | a resposta aparece **uma vez** na tela |
| 4.4 | Joana | `pts_criar_tarefa(demanda=N)` com **`DEM-…` na descrição** (A-1); com a JANELA/2 aberta pelo Renato, `ordem_emitir` ao `dev1-claude` | `encaminhado` → `em_execucao` |
| 4.5 | Maestro/D1 | conclusão com a linha `ENTREGA: repo= ramo= commit=<40>` (VINCULO/1.1) ou impedimento | tela: "Entrega registrada (versão xxxxxxx)" ou "A equipe registrou um impedimento…" (texto padronizado, M-2) |
| 4.6 | Renato | "Pedir correção" na entrega | a Joana vê a correção |
| 4.7 | Renato | Encerrar | `06-conferir-encerramento.sql` |

Sem a linha `ENTREGA:` a conclusão aparece como andamento, não como entrega (M-1). O texto cru da fase fica só para a Joana.

## 5. Dependências que continuam

- D8: hospedar a rota e ligar a tela (passos 6–7). Sem isso, a 1ª utilização não tem tela.
- D3: conferir o commit da guarda e cada passo (I-5).
- Renato: decisões dos passos 0b, 1, 4 (ciência), 5 e o e-mail do login no passo 4.
- Tela de assinatura do Motor (passkey sobre `ESTUDIO-MOTOR-AUTORIZA/2`): não existe; enquanto não existir, o Motor fica bloqueado.
