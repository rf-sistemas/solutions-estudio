# Joana na conversa do Estúdio · ida e volta com o canal do D4 v4 (Demanda 20)

D7 · 20/12/2026 · ramo `claude/d7-joana-estudio` (base: SOL v14 publicada, main `96ee6e3`). **Atualizado às 23h (UTC) para o canal D4 v4 `9835cf8`** (decisão da coordenação 22:56Z). Sem PR, merge, publicação, SQL aplicado,
implantação, credencial ou despesa. **Desligado por padrão**: com este ramo publicado, a SOL continua igual à v14 até o Renato ligar.

## 1. O que já existe (investigação)

| Peça | Situação |
|---|---|
| Conector MCP da Joana (`mcp-estudio`, no ar no HML) | A Joana já usa `demandas`, `demanda_detalhe`, `comentar_demanda` e as ferramentas `pts_*`/`central_*`. Não há ferramenta de conversa com o Estúdio no ar. |
| PTS (`pts-hml`, no ar) | Registro de tarefas e ordens entre agentes. Liga demanda → tarefa (`pts_criar_tarefa` com `demanda`). Não fala com a tela do Estúdio. |
| Canal Joana × Estúdio do **D4** (`claude/d4-joana-estudio-maestro`, `be0b5be` → v4 `9835cf8`) | Pronto em ramo, **não aplicado**: banco `estudio_joana`, rota `/estudio/v1/` (pedido com protocolo `DEM-…`, mensagens, anexos), ferramentas MCP `estudio_caixa`, `estudio_pedido`, `estudio_responder`, `estudio_encaminhar`, `estudio_anexo` (patch para o MCP v16 do D1). |
| Encaixe do **D8** para a SOL (`claude/d8-estudio-integral` @`3589450`, encaixe igual ao da `1c5d140`, `encaixe-sol/`) | Pronto em ramo: `sol-canal-joana.js` (só o cliente e o adaptador do D4) e o patch de 15 linhas do `index.html` (a IDA). Desligado por padrão. |
| HML hoje (lido só por SELECT) | Sem o schema `estudio_joana` e sem a função `estudio-joana`. Por isso a ida e volta real ainda não é possível: depende das decisões da seção 5. |

Conclusão: **não há o que criar do zero.** A ida é do D4/D8; faltava a **volta dentro da conversa da SOL**. Este ramo junta as duas
coisas na SOL publicada, sem alterar arquivos do D4, D6 ou D8 (os 3 que a página precisa entram idênticos aos dos donos).

## 2. O que este ramo faz

| Arquivo | Mudança |
|---|---|
| `index.html` | o patch do D8 (encaixe, notas do seletor, `enviar()` → `enviarJoana()`), refeito sobre a v14 publicada; + 1 `<script>` do D7; bolha própria **"JOANA · COORDENAÇÃO · DEM-…"** |
| `paineis/estudio-joana.js` (novo, D7) | a VOLTA: lê `SolCanalJoana.novidades` do projeto aberto (a cada 20 s, ao voltar à aba e ao reabrir o projeto) e desenha só o que a Joana/Maestro escreveram; sem duplicar; evento `estudio:joana-mensagem` para a futura geração de demandas |
| `paineis/estudio-visual.js` | Sair apaga também `sol_joana:*` (o que o encaixe guarda no aparelho) e `sol_joana_vistos_v1` |

| `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js` (D8 @3589450 = 1c5d140), `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs` (D4 **v4 @9835cf8**; o núcleo é o mesmo da be0b5be, o adaptador muda) | trazidos **byte a byte** do commit do dono, no mesmo caminho (como as etapas do D6 nas v12–v14), para a página não pedir arquivo que não existe. Nenhuma linha do D7 neles; o teste J-00 confere o blob. Quando os ramos do D4/D8 entrarem, o git vê o mesmo conteúdo. |

## 3. Regras do Renato

- **Não encaminhar mensagens da Joana ao Claude:** a bolha da Joana é só leitura; o módulo não chama o Motor, não escreve na caixa de texto e
  o texto dela não entra em nenhum pedido (J-04). Com o canal ligado, Automático e Joana vão ao canal da Joana; o Motor só com protocolo
  autorizado pelo Renato (regra do D4, J-07).
- **Sem imitação da Joana:** nada gera, completa ou simula resposta. Na prova, a resposta é um texto fixo que diz que foi gravado pelo teste,
  pela mesma ferramenta MCP que a Joana usa (`estudio_responder`).

## 4. Prova de ida e volta com o D4 v4 (`bash testes/joana/rodar-v4.sh`, 13/13)

Página real da SOL (Chromium) + encaixe do D8 + cliente/adaptador do D4 v4 + **rota do D4 v4 com a conferência do cadastro assinado (B-1)**
atrás do anfitrião do D8 + **banco `estudio_joana/4` num Postgres 16 descartável montado pelo `testes/base.sh` do próprio D4**
(cadastro fictício assinado pela passkey de TESTE) + ferramentas MCP do D4 v4 chamadas como funções. A prova anterior (v3) fica em
`testes/joana/saidas/sol-joana-ida-e-volta-v3.txt`.

| Teste | Prova |
|---|---|
| J-00 | os 3 arquivos do D8/D4 no ramo = blobs dos donos |
| J-01 | desligado = v14 publicada |
| J-02 | IDA: o pedido vira demanda `DEM-…` pela rota v4; Motor 0 |
| J-03 | `estudio_caixa` mostra o pedido; `estudio_responder` grava a resposta |
| J-04 | VOLTA: bolha "JOANA · COORDENAÇÃO · DEM-…"; não vai à caixa nem ao Motor |
| J-05 | reabrir e buscar de novo: aparece uma vez |
| J-06 | outra pessoa cadastrada não vê a conversa de quem pediu |
| J-07 | Motor sem protocolo autorizado: bloqueado |
| J-08 | Sair apaga `sol_joana:*` e o que a aba viu |
| J-09 | **v4 B-1:** sem cadastro assinado, nada é gravado e o texto volta à caixa |
| J-10 | anexo pela conversa chega com o mesmo SHA-256 e a Joana o vê em `estudio_pedido` |
| J-11 | **teste só com quem está em `data-pessoas`:** fora da lista, a SOL é a v14 (Automático → Motor) |
| J-12 | no ramo: encaixe desligado e, quando ligado, só para `renato.couto` |

**INT-1 (achado do D5):** o adaptador v4 confere o hash da mensagem da marcação do D6 pelo critério antigo (texto do data URL), e o D6
manda o dos bytes desde a etapa 6. Isso só afeta mensagens do D6 levadas ao canal (caminho da etapa 8 do D6); a conversa do Estúdio
(texto e anexos, J-02 e J-10) não passa por ele. **A correção é do D4** (aceitar o SHA-256 dos bytes); até agora não há commit novo no
ramo do D4 depois do `9835cf8`. Quando houver, trocar o adaptador pelo novo (byte a byte), ajustar `D4C` no teste e rodar `rodar-v4.sh`.

## 5. Ferramentas da Joana no conector (D1/D4) — preparado, não aplicado

- O patch do D4 `joana-estudio-d4/mcp/integracao-mcp-v16-5e13325.patch` (1 import + 1 bloco no `mcp-estudio-v21/index.ts`) **aplica limpo**
  (`git apply --check`) na v16 do D1 `5e13325` **e** na candidata v17 do D1 `5301294` (`claude/d1-mcp-avisos`, `central_avisos`).
- R-1 (Joana pelo MCP, depois distribuição pelo Maestro): no 1º teste bastam `estudio_caixa`, `estudio_pedido` e `estudio_responder`.
  `estudio_encaminhar` (cria a tarefa PTS ligada ao protocolo, para o Maestro distribuir) fica para o passo seguinte.
- Quem aplica é o D1 (dono do MCP), sobre a versão que estiver implantada; o D7 não altera o MCP. Se o acesso da Joana em `mcp_acessos`
  tiver lista de ferramentas, as novas precisam entrar nela.
- Roteiro do 1º teste real: `JOANA-TESTE-REAL.md`.

## 6. Ordem para ligar de verdade (decisões do Renato)

1. SQL do canal do D4 **v4** no HML + rota `estudio-joana` (D4), já com a correção do INT-1.
2. Patch das ferramentas no conector da Joana (D1, sobre a versão implantada).
3. Cadastro individual **só do Renato** no projeto do teste, assinado com a passkey dele (tela de assinatura do D4).
4. Merge deste ramo e `data-ligado="1"` (o `data-pessoas="renato.couto"` já está no ramo).

Nada disso foi feito. **Reversão:** descartar o ramo (nada publicado). Depois de publicado: tirar `data-ligado` (desliga) ou `git revert` do merge.

## Atualização para a última entrega do D8 (3589450) e CV-1

- O encaixe `sol-canal-joana.js` passou da `4cc3f05` para a `3589450`, que tem o mesmo blob da `1c5d140`. A cópia continua byte a byte (J-00). O D4 continua na v4 `9835cf8`, porque não há commit do D4 depois dela.
- **CV-1 (cópia velha do encaixe):** com a `4cc3f05`, um pedido do D6 que ia à Joana recebia o DEM, mas o rascunho do D7 continuava pendente. Ao recarregar a página, ele voltava para a caixa de texto e podia ser enviado de novo. A `1c5d140` confirma o rascunho pelo DEM, do mesmo jeito que o aceite do Motor. Ela só usa a API pública `EstudioRascunho` e `SOL_VISUAL`.
- O J-13 prova a correção. A contraprova com o encaixe antigo falha no J-00 e no J-13 (`testes/joana/saidas/contraprova-cv1-encaixe-4cc3f05.txt`).
- Resultado: `bash testes/joana/rodar-v4.sh` **14/14**. As suítes da v14 neste ramo seguem verdes. O canal continua **desligado**: não há `data-ligado` no `index.html`.
- O INT-1 continua aberto no D4 v4. Não afeta a SOL, porque o painel confere os bytes (parecer do D5).

## Entrada na SOL v15 (21/12, pedido do Renato e da Joana)

- O ramo foi atualizado sobre o main f36753f: SOL v15, etapa 7 e tela de assinatura. No `paineis/estudio-visual.js`, o conflito foi resolvido mantendo as duas regras: o E7-7 (atalhos preservados) e a limpeza do `sol_joana:` no Sair.
- O encaixe é o do D8 3589450, igual ao da 1c5d140.
- O `index.html` agora tem **`data-ligado="1"`** e `data-pessoas="renato.couto"`. Para qualquer outra pessoa, a SOL funciona como na v15 (teste J-14).
- O HML foi lido só por SELECT em 21/12: o schema `estudio_joana` existe, a função `estudio-joana` está ativa e há 1 cadastro assinado no projeto `teste`.
- **Para desligar:** tirar `data-ligado="1"` da linha do `sol-canal-joana.js` no `index.html`. Para tirar tudo: `git revert -m 1 <merge>`.
- Testes:
  - os servidores de teste do D7 passaram a servir `.mjs` como `text/javascript`, como o GitHub Pages faz;
  - nos testes do D6 rodados pela etapa 7, isso é feito por `testes/etapa7/mime-mjs.mjs`, sem alterar os arquivos do D6.
