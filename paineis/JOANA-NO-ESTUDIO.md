# Joana na conversa do Estúdio · prova de conceito de ida e volta (Demanda 20, prioridade 1)

D7 · 20/12/2026 · ramo `claude/d7-joana-estudio` (base: SOL v14 publicada, main `96ee6e3`). Sem PR, merge, publicação, SQL aplicado,
implantação, credencial ou despesa. **Desligado por padrão**: com este ramo publicado, a SOL continua igual à v14 até o Renato ligar.

## 1. O que já existe (investigação)

| Peça | Situação |
|---|---|
| Conector MCP da Joana (`mcp-estudio`, no ar no HML) | A Joana já usa `demandas`, `demanda_detalhe`, `comentar_demanda` e as ferramentas `pts_*`/`central_*`. Não há ferramenta de conversa com o Estúdio no ar. |
| PTS (`pts-hml`, no ar) | Registro de tarefas e ordens entre agentes. Liga demanda → tarefa (`pts_criar_tarefa` com `demanda`). Não fala com a tela do Estúdio. |
| Canal Joana × Estúdio do **D4** (`claude/d4-joana-estudio-maestro`, `be0b5be` → v4 `9835cf8`) | Pronto em ramo, **não aplicado**: banco `estudio_joana`, rota `/estudio/v1/` (pedido com protocolo `DEM-…`, mensagens, anexos), ferramentas MCP `estudio_caixa`, `estudio_pedido`, `estudio_responder`, `estudio_encaminhar`, `estudio_anexo` (patch para o MCP v16 do D1). |
| Encaixe do **D8** para a SOL (`claude/d8-estudio-integral` @`4cc3f05`, `encaixe-sol/`) | Pronto em ramo: `sol-canal-joana.js` (só o cliente e o adaptador do D4) e o patch de 15 linhas do `index.html` (a IDA). Desligado por padrão. |
| HML hoje (lido só por SELECT) | Sem o schema `estudio_joana` e sem a função `estudio-joana`. Por isso a ida e volta real ainda não é possível: depende das decisões da seção 5. |

Conclusão: **não há o que criar do zero.** A ida é do D4/D8; faltava a **volta dentro da conversa da SOL**. Este ramo junta as duas
coisas na SOL publicada, sem alterar arquivos do D4, D6 ou D8 (os 3 que a página precisa entram idênticos aos dos donos).

## 2. O que este ramo faz

| Arquivo | Mudança |
|---|---|
| `index.html` | o patch do D8 (encaixe, notas do seletor, `enviar()` → `enviarJoana()`), refeito sobre a v14 publicada; + 1 `<script>` do D7; bolha própria **"JOANA · COORDENAÇÃO · DEM-…"** |
| `paineis/estudio-joana.js` (novo, D7) | a VOLTA: lê `SolCanalJoana.novidades` do projeto aberto (a cada 20 s, ao voltar à aba e ao reabrir o projeto) e desenha só o que a Joana/Maestro escreveram; sem duplicar; evento `estudio:joana-mensagem` para a futura geração de demandas |
| `paineis/estudio-visual.js` | Sair apaga também `sol_joana:*` (o que o encaixe guarda no aparelho) e `sol_joana_vistos_v1` |

| `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js` (D8 @4cc3f05), `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs` (D4 @be0b5be) | trazidos **byte a byte** do commit do dono, no mesmo caminho (como as etapas do D6 nas v12–v14), para a página não pedir arquivo que não existe. Nenhuma linha do D7 neles; o teste J-00 confere o blob. Quando os ramos do D4/D8 entrarem, o git vê o mesmo conteúdo. |

## 3. Regras do Renato

- **Não encaminhar mensagens da Joana ao Claude:** a bolha da Joana é só leitura; o módulo não chama o Motor, não escreve na caixa de texto e
  o texto dela não entra em nenhum pedido (J-04). Com o canal ligado, Automático e Joana vão ao canal da Joana; o Motor só com protocolo
  autorizado pelo Renato (regra do D4, J-07).
- **Sem imitação da Joana:** nada gera, completa ou simula resposta. Na prova, a resposta é um texto fixo que diz que foi gravado pelo teste,
  pela mesma ferramenta MCP que a Joana usa (`estudio_responder`).

## 4. Prova de conceito (`testes/joana/ida-e-volta.test.mjs`, 9/9)

Página real da SOL (Chromium) + encaixe do D8 + cliente/adaptador do D4 + rota do D4 atrás do anfitrião do D8 + banco do D4 em PGlite (dados fictícios).

| Teste | Prova |
|---|---|
| J-00 | os 3 arquivos do D8/D4 no ramo = blobs dos donos |
| J-01 | desligado = v14 publicada (Automático vai ao Motor; nenhuma bolha da Joana) |
| J-02 | IDA: o pedido vira demanda `DEM-…` pela rota; Motor 0 |
| J-03 | lado da Joana: `estudio_caixa` mostra o pedido; `estudio_responder` grava a resposta |
| J-04 | VOLTA: bolha "JOANA · COORDENAÇÃO · DEM-…" com o texto; não vai à caixa nem ao Motor |
| J-05 | reabrir o projeto e buscar de novo: a resposta aparece uma vez |
| J-06 | outra pessoa não vê a conversa de quem pediu |
| J-07 | Motor sem protocolo autorizado: bloqueado, nada sai |
| J-08 | Sair apaga `sol_joana:*` e o que a aba viu |

Rodar: `D8_LAB=<worktree de 4cc3f05 com npm install em estudio-integrado/canal-d4> node --test --test-concurrency=1 testes/joana/ida-e-volta.test.mjs`.
A prova usa o D4 `be0b5be` (banco v3), a mesma combinação que o D8 ensaiou. O D4 v4 (`9835cf8`) muda o adaptador (G-3/G-10) e o banco (`/4`)
sem mudar a API da tela; quando ele for o escolhido, basta trocar `D4C` no teste e rodar de novo.

## 5. Para a prova REAL com a Joana (decisões do Renato, nesta ordem)

1. Aplicar no HML o SQL do canal do D4 (versão a escolher: v3 `be0b5be` ou v4 `9835cf8`) e publicar a rota `estudio-joana`.
2. Ligar as ferramentas `estudio_*` no conector da Joana (patch do D4 sobre o MCP do D1).
3. Cadastro individual (Renato e quem mais for usar) e ciência dos anexos, pelo fluxo assinado do D4.
4. Merge dos arquivos do D4 e do D8 e deste ramo; ligar com `data-ligado="1"` no `<script>` do encaixe.
5. Teste com a Joana de verdade: Renato escreve no Estúdio, a Joana lê na caixa do conector dela e responde; a resposta aparece na conversa.

Nada disso foi feito. **Reversão:** descartar o ramo (nada publicado). Depois de publicado: tirar `data-ligado` (desliga) ou `git revert` do merge.
