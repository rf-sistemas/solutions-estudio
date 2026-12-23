# Pacote único da 1ª utilização assistida — canal Joana × Estúdio (D4 · Demanda nº 20 · v4, segurança final do canal)

**Nada disto foi executado.** Cada passo é decisão nominal do Renato (I-5), com conferência do D3 depois de cada um.

**Decisão da coordenação (20/12, v4):** o **Motor Claude e as suas chaves ficam preservados**. Não se retira nem desativa chave.
O antigo passo 0b ("retirar a chave da IA") **saiu do roteiro**. A barreira contra gasto não autorizado é a **guarda v4**, no servidor:

- sem autorização assinada pela passkey do Renato, **nada** vai ao Motor;
- isso vale para `pedido` e também para a continuação interna `continuar` (N-1);
- os limites valem pelo **corpo assinado**: UPDATE no banco não amplia nada (N-2);
- o mesmo uso reapresentado não repete o trabalho pago (G-5).

O Claude continua **opção autorizada**: o Renato autoriza UM pedido e UM texto exato, com 1 a 3 usos e validade de 1 a 24 h. Ele assina na tela `assinatura/assinar-estudio.html`.

Escopo da 1ª vez:
- **só o Renato**, no projeto **`teste`**, com um pedido pequeno;
- **nenhuma autorização do Motor assinada** (o Motor fica bloqueado);
- **sem o patch novo do MCP** e sem D3 na tarefa.

Integridade: `MANIFESTO.sha256`. O comando `bash joana-estudio-d4/pacote-1a-utilizacao/conferir-pacote.sh` confere tudo sem rede e sem alterar nada.

## 1. Conteúdo

| Peça | Arquivo | Achado |
|---|---|---|
| Conferência antes (só SELECT) | `00-conferir-antes.sql` | I-1, I-2, I-4 |
| Motor com a guarda v4, sobre a versão implantada | `../implantacao/estudio-motor/index.ts` (+ `guarda-sobre-59075ff.patch`, `conferir.sh`), `../motor/guarda-motor.ts`, `../../custodia/ordens-core.mjs` | I-1, M-4, B-2, **N-1, N-2, G-5** |
| Wrapper da função no HML (formato da versão 8 de hoje) | `wrapper-estudio-motor-hml.ts` | I-1 |
| Projeto `teste` (opcional, decisão do Renato) | `01-projeto-teste.sql` | I-2 |
| SQL do canal v4 (contrato `estudio_joana/4`) e volta | `../sql/d4_joana_estudio.sql`, `../sql/d4_joana_estudio_volta.sql` | M-1..M-4, **N-1, N-2, V-1, B-1** |
| Tela de assinatura do Renato (cadastro, ciência, Motor Claude) | `../assinatura/assinar-estudio.html` (+ `.mjs`, `corpos.mjs`) | **B-1**, M-4 |
| Bucket privado exclusivo | `03-bucket-privado.sql` | I-4, B-1 (3ª) |
| Cadastro individual do Renato (assinado) e ciência (opcional) | `04-cadastro-e-ciencia.sql` | I-3, M-3, B-3, **B-1** |
| Rota do Estúdio (hospedagem do D8) + conferência do cadastro + C-2 (etapa 8) | `../rota/estudio-joana.ts`, `../rota/conferir-cadastro.ts`, `../rota/aprovacoes.ts` | I-3, **B-1**, C-2 |
| Encerramento (só SELECT) e volta do banco | `06-conferir-encerramento.sql`, `07-volta-completa.sql` | — |

## 2. Ordem de implantação

**Princípio v4:** o Motor está ATIVO no HML hoje (59075ff sem guarda, com a chave). O que importa é **fechar o gasto automático o quanto antes**, sem tocar na chave. Por isso a guarda vem **primeiro**.

Sem o SQL v4, a guarda **falha fechada (503)**: nada vai ao Motor, nem `pedido` nem `continuar`. O D3 já confirmou "guarda sem SQL = 503".

O SQL vem logo depois. Ele é inerte até a rota existir.

| # | Quem | Passo | Conferir antes de seguir | Volta do passo |
|---|---|---|---|---|
| 0 | Renato | `00-conferir-antes.sql`. Autorização nominal com o SHA do SQL v4 e o commit desta entrega (I-5). Parecer do D3 sobre o commit. | tudo como esperado; a chave da IA **continua presente** (não mexer) | — |
| 1 | Renato | Implantar `estudio-motor` com `wrapper-estudio-motor-hml.ts`, com `<SHA>` = commit v4 conferido. **Pode vir antes do SQL.** | fumaça A (abaixo) | **manter a guarda**. Nunca voltar a 59075ff (com a chave presente, reabre o Motor sem guarda) |
| 2 | Renato | `../sql/d4_joana_estudio.sql` | `estudio_joana('versao')` → `estudio_joana/4` (+ `aprovacoes: estudio_joana.aprovacoes/1` na v5); `conferir_cadeia` → `ok:true, eventos:0`; fumaça B | `07-volta-completa.sql` (a guarda volta a 503: seguro) |
| 2a | Renato (com D7) | Publicar `joana-estudio-d4/assinatura/` no endereço da passkey (`rf-sistemas.github.io`, como a tela da chave do D3). Só estático, sem rede. | a tela abre e diz "Arquivos conferidos" | despublicar |
| 3 | Renato | `03-bucket-privado.sql` | `public = false`; 0 políticas | apagar o bucket vazio |
| 3a | Renato | `01-projeto-teste.sql`, só se o passo 0 mostrar que `teste` não existe | `teste` ativo | ver o arquivo |
| 4 | Renato | `04-cadastro-e-ciencia.sql`: uuid do login, assinar "Cadastro individual" na tela 2a, colar a linha. **Ciência: não** (C-3). | 1 acesso ativo, com `corpo` ESTUDIO-CADASTRO/1 | `revogar_acesso` (sem passkey) |
| 5 | D8 | Hospedar `rota/estudio-joana.ts` com `cadastro = criarConferenciaCadastro(rpc)` (chave fixada do Renato), login → `usuario`, `service_role` → `rpc`, bucket do 3 → `armazem`. Recomendado exigir `operadores` no anfitrião. | `GET /estudio/v1/pedidos` com a sessão do Renato → 200; outro login → 403; sem `cadastro` injetado → 503 | retirar a rota |
| 6 | D8 | Tela: canal Joana (`criarCanalJoanaD4`), "Automático" → canal Joana. **Não** ligar o "Automático" ao Motor. | selo "Joana · resposta agendada" | voltar ao canal simulado |
| 7 | Renato | Teste assistido (§4), fora da janela do ensaio H-5 (C-5), e `06-conferir-encerramento.sql` | 0 ao Motor; cadeia ok | — |
| — | — | Patch do MCP: **não na 1ª vez** (C-4) | — | — |
| 7a | Renato | **v4 já implantada → v5.1:** seguir `../evolucao-v4-v5/ROTEIRO-V5.md` (conferir antes, SQL em uma transação, conferir depois). Pré-requisito do CV-2: login da Joana com papel `joana` em `mcp_acessos`. | pedidos e eventos iguais antes e depois; contrato `estudio_joana/4` | `../sql/d4_joana_estudio_volta_v5_para_v4.sql` (sem perda de dado) |
| 8 | Renato | **Etapa 8 (v5, só depois do teste assistido):** na tela 2a, "Revisor visual" para quem decide; criar no cofre a chave do C-2 (`C2_CHAVE_PRIVADA_JWK`, credencial nova = decisão do Renato) e o D8 passa `criarAssinadorDeJwk(chave)` à rota | `GET /estudio/v1/aprovacoes/chave` → 200 sem `d`; `POST` sem revisor → 403; Maestro sem aprovação → 428 | `retirar_revisor`; tirar a chave (POST volta a 503, nada é gravado) |

**Fumaça A (passo 1, sem gastar nada, sessão do Renato):**
- `abrir` → 200 (inalterado);
- `pedido` sem protocolo → 428;
- `pedido` com `projeto: "sol"` → 403;
- `pedido` com protocolo `DEM-…` → 503 (sem SQL: falha fechada);
- `custo` → 200 (inalterado);
- `continuar` interno para os pedidos 1 e 2 que estão abertos no HML → 409 ou 503: o trabalho **não** recomeça.

**Fumaça B (depois do passo 2):**
- `pedido` com protocolo e sem autorização → 403;
- `continuar` para pedido sem uso ligado → 403;
- `autorizar_acesso` só com o texto `"renato.couto"` → 403;
- `select count(*) from estudio_joana.autorizacoes_motor` → 0.

**Por que não há consumo automático não autorizado:**

1. **`pedido`.** Exige protocolo, autorização com a passkey conferida pela chave fixada e corpo vigente. "Vigente" é pela validade e pelos usos **assinados**, contados nos registros só de inserção.
2. **`continuar`.** Só passa com todas estas condições: um uso consumido ligado àquele pedido do Motor, estado salvo, passkey e validade assinada conferidas de novo, e no máximo 12 continuações por uso. Quando os pedidos 1 e 2 do HML chegam por esse caminho, são recusados.
3. **Retentativa.** O mesmo `uso` → 409; não repete o trabalho.
4. **Alteração de banco.**
   - Os gatilhos impedem UPDATE ou DELETE na autorização e nos usos.
   - Se o dono do banco desligar os gatilhos, a guarda ainda conta pelo corpo assinado.
   - O rastro fica: `conferir_cadeia` acusa evento apagado.
5. **Na 1ª vez** não se assina nenhuma autorização do Motor. Ele fica bloqueado por desenho.

**Para usar o Claude depois (opção autorizada, preservada):**
1. Na tela 2a, escolher "Motor Claude".
2. Preencher o protocolo `DEM-…`, o texto exato, 1 a 3 usos e 1 a 24 h.
3. Assinar com a passkey e colar a linha `autorizar_motor`.
4. Só então o pedido com esse protocolo e esse texto vai ao Motor, com no máximo os usos e as horas assinados.

AUTORIZA-IA/1 (gestão financeira, entrega de custos 52817ca) ainda **não** está habilitada no Motor. Quando for, será uma exigência **a mais**, nunca substituta.

**Por que não há indisponibilidade:**
- `abrir`, `aprovar` e `custo` seguem iguais (`conferir.sh`: 59075ff + 8 linhas, nenhuma removida).
- O bloqueio de `pedido`/`continuar` sem autorização é o estado desejado, com motivo (428/403/409/503), nunca 500.

## 3. Reversão (ordem inversa)

1. **Tela e rota (D8):** voltar ao canal simulado e retirar a rota. As pendências ficam no aparelho.
2. **Cadastro e ciência:** `revogar_acesso` / `revogar_ciencia`. Fecham na hora e não precisam de passkey.
3. **Banco:** `07-volta-completa.sql` (exportar a cadeia antes). Com a guarda no ar, o Motor volta a 503, que é seguro.
4. **Bucket e projeto `teste`:** ver os arquivos 03 e 01.
5. **Guarda do Motor:** **fica**. Voltar o wrapper a 59075ff com as chaves preservadas reabre o gasto automático. Isso só pode acontecer por decisão expressa do Renato, sabendo disso.

## 4. O teste assistido (≈ 20 min, fora da janela H-5)

| # | Quem | Ação | Esperado |
|---|---|---|---|
| 4.1 | Renato (tela) | Projeto `teste` → pedido curto + print | protocolo `DEM-AAAAMMDD-XXXXXXXX`; demanda em `demandas` (origem `estudio`) |
| 4.2 | Renato | Recarregar e tocar duas vezes; desligar o Wi-Fi, mandar uma 2ª mensagem, religar | **uma** demanda; a mensagem sai da fila quando a rede volta |
| 4.3 | Joana | `demandas` → `comentar_demanda` | a resposta aparece **uma vez** na tela |
| 4.4 | Joana | `pts_criar_tarefa(demanda=N)` com **`DEM-…` na descrição**; com a JANELA/2 aberta pelo Renato, `ordem_emitir` ao `dev1-claude` | `encaminhado` → `em_execucao` |
| 4.5 | Maestro/D1 | conclusão com a linha `ENTREGA: repo= ramo= commit=<40>` ou impedimento | "Entrega registrada (versão xxxxxxx)" ou "A equipe registrou um impedimento…" |
| 4.6 | Renato | "Pedir correção" na entrega | a Joana vê a correção |
| 4.7 | Renato | Encerrar | `06-conferir-encerramento.sql` |

V-1: um `PARECER:` só vira "aprovado" ou "correção" se cumprir todas estas condições:
- vier de ordem revisar/auditar endereçada ao revisor (desenvolvedor-3 ou o revisor da tarefa, nunca o executor nem quem entregou);
- citar a própria ordem;
- citar o commit da última entrega.

Fora disso, fica "em revisão", com o motivo só para a Joana. Na 1ª vez não há auditoria (C-4).

## 5. Dependências que continuam

- **Renato:** decisões dos passos 0, 1, 2, 2a (publicar a tela de assinatura), 3, 3a e 4.
- **D7:** publicação da tela 2a no endereço da passkey.
- **D8:** hospedar a rota com a conferência do cadastro e ligar a tela (passos 5–6). Sem isso, a 1ª utilização não tem tela.
- **D3:** conferir o commit da guarda v4 e cada passo (C-6).
- **D6:** pacote do canal com imagens (G-3, lado D6). O D4 já aceita o formato que o D6 entrega à SOL e recusa com 422 o que não consegue ler.
- **Custos (52817ca):** AUTORIZA-IA/1 só depois de habilitada por decisão própria; a guarda já a reconhece e recusa.
