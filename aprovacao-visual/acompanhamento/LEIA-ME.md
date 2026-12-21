# Acompanhamento dos desenvolvedores D1–D8 (D6, 21/12/2026)

## Acompanhamento por demanda (21/12, ramo `claude/d6-acompanhamento-demandas`): prévia para aprovação
Página própria `por-demanda/index.html`, que reaproveita o núcleo. O painel D1–D8 aprovado não mudou. Veja `por-demanda/LEIA-ME.md`.

## Resumo automático para a Joana (21/12, ramo `claude/d6-resumo-automatico`): proposta, não ligada
Pasta `automatico/`: consulta pelo MCP (`acompanhamento_resumo`), eventos de início, conclusão, impedimento e disponibilidade (`ACOMPANHAMENTO-EVENTO/1`),
aviso de conclusão pela trilha que já existe (`pts_hml.alertas` → `central_avisos` do D1), travas contra dado antigo e duplicidade.
Contrato: `automatico/CONTRATO-RESUMO-AUTOMATICO.md`. O painel não muda de aparência. No núcleo só entraram dois campos novos no monitor
(`situacao.provaEm`, `conclusoes[]`), compatíveis com a v17.

## Monitoramento de atividade (Joana, 21/12, prioridade máxima) — o que vale agora
Uma situação por desenvolvedor, sempre com a prova (fonte e horário), nos **oito cartões na mesma tela**:

| Situação | Quando | Nunca |
|---|---|---|
| 🟢 Trabalhando agora | ordem em curso na Central ou **sessão manual** aberta, com registro do próprio dev nas últimas 12 h | por commits |
| 🔴 Impedido | impedimento atual (Central, regras V1–V3 de vencimento) ou sessão manual impedida, **com o motivo** | |
| 🟡 Aguardando aprovação ou dependência | entrega aguardando aprovação (PTS), sessão "aguardando" (motivo) ou ordens sem canal | |
| 🔵 Disponível para nova atividade | só quando uma fonte **afirma**: conclusão de sessão com `disponivel=true`, Maestro real "livre", ou Central (ativo + canal ligado + conclusão própria nas últimas 12 h + nada aberto) | pela ausência de commits ou de registro; simulação do Maestro não conta |
| ⚪ Sem informação atual | o resto | não quer dizer parado nem disponível |

Cada cartão: atividade atual (com a demanda) · início e tempo em execução · última atualização e fonte · motivo (impedimento/aguardando) ·
última entrega (conclusão; envio ao ramo só na falta, marcado "envio") · demandas atribuídas (com "também com Dx" quando duas pessoas têm a mesma) ·
⚠ alerta de atividade sem atualização (sinal combinado na sessão ou 60 min; é para conferir, não indica parado). Filtros por situação e por ⚠.
Botões **📋 Resumo para a Joana** (texto pronto e JSON `ACOMPANHAMENTO-RESUMO/1` para copiar) e **＋ Sessão manual** (formulário ou linha
`SESSÃO: …`; avisa se a demanda já está com outra pessoa; na prévia é simulação local, com "Desfazer").

- Sessões manuais: `sessoes/sessoes-manuais.js` (contrato `SESSAO-MANUAL/1`), `sessoes/CONTRATO-SESSOES-MANUAIS.md` (D1 e D4),
  SQL proposto `sessoes/sql/` (não aplicado; ensaio em Postgres descartável 22/22).
- `FONTES-AUTOMATICAS.md`: o que já vem sozinho das fontes (e o que não vem). `DEPENDENCIAS-FUNCIONAMENTO-REAL.md`: o que falta e de quem.
- Testes: núcleo 32 (`teste/acompanhamento.test.cjs`), navegador 13 (`teste/acompanhamento-e2e.mjs`), mutações 71/71, SQL 22/22.

As seções abaixo registram as entregas anteriores (mesmo painel).

Prévia funcional de um painel, dentro do Solutions Estúdio, que mostra para cada desenvolvedor (D1 a D8):

| Pedido | Onde aparece | De onde vem (dado real) |
|---|---|---|
| Desenvolvedor e especialidade | topo do cartão | papel e situação do **Registro de Agentes do D7** quando houver cadastro; texto de apoio do D6 para quem ainda não tem |
| Atividade atual | "Atividade atual" | ordem aberta mais recente na **Central** (fase escrita pelo próprio agente); fora da Central, o último envio ao ramo `claude/dN-*` |
| Última atualização | "Última atualização" | a mais nova entre as fases do próprio agente na Central e os envios aos ramos dele, sempre com a fonte |
| Tempo em atividade ou sem atualização | "Tempo" | "em atividade há…" (desde a 1ª fase de trabalho da sessão atual) ou "sem atualização registrada há…" (acima de 12 h) |
| Ordens pendentes e concluídas | "Ordens" | `pendentes`, `em execução`, `impedidas`, `concluídas` (ordens de **controle** da janela ficam fora) |
| Impedimentos e motivo | "Impedimentos" | ordens `impedida`, motivo do último registro de impedimento (sem cifra, sem token) |
| Entregas aguardando aprovação | "Aguardando aprovação" | tarefas do PTS em `aguardando_aprovacao` e decisões pendentes; as classificadas como **teste técnico** ficam fora (mesma regra da tela Aprovações) |
| Progresso por demanda | "Progresso por demanda" + tabela | por tarefa da Central: concluídas ÷ (total − canceladas); por demanda da Joana: etapa X de 5 |

## Evolução (21/12): visão executiva
Pedido "Evolução do painel D1–D8". A identidade visual é a mesma (cores, selos, cartões e filtros da SOL v15/v16).

- **Visão executiva** (inicial; alterna com **Detalhada**, a da primeira entrega; a escolha fica no aparelho em `localStorage sol-d6-acomp-visao`, ou `?visao=`):
  os 8 desenvolvedores de uma vez, 4 colunas × 2 linhas ocupando a altura da tela, quando a área tem pelo menos 760 × 520 px:
  Galaxy Tab deitado (1138×712, e 838×616 dentro do Estúdio), Dell notebook (1280×800, e 1016×704 dentro do Estúdio).
  Em retrato, os cartões seguem em 2 colunas com rolagem.
- **Cada cartão**: identificação e especialidade · estado operacional · atividade atual · última atualização e fonte ·
  progresso comprovado · impedimentos · entregas aguardando aprovação. **Tocar ou clicar abre os detalhes já desenvolvidos**,
  agora com "Estado operacional" (com a fonte de cada motivo), "Progresso comprovado" e "Maestro (D1)".
- **Especialidades de referência**: D4 Comunicação e integração · D6 Aprovação visual e painéis · D8 Integração e validação ponta a ponta.
- **Três coisas que nunca se misturam** (selo e borda do cartão):
  - **Atividade comprovada**: registro do próprio desenvolvedor nas últimas 12 h (fase na Central ou envio ao ramo dele).
  - **Sem dados**: nenhuma fonte lida registra nada. Não quer dizer parado.
  - **Indisponível**: uma fonte AFIRMA, com motivo: Maestro (D1), Registro (D7) ou Central (agente desligado, canal desligado, marcado pela detecção de batimento).
  Um desenvolvedor pode ter atividade comprovada e estar indisponível para ordens ao mesmo tempo; o cartão mostra os dois.
- **Progresso comprovado**: na Central, só ordens com conclusão escrita pelo próprio agente (canceladas fora) e entregas com a linha
  `ENTREGA: repo= ramo= commit=`; fora da Central, envios ao repositório em 7 dias (não mede quanto da demanda está pronto).
- **Maestro do D1** (`claude/d1-maestro-distribuicao` 31e9626, MAESTRO-DISTRIBUICAO/1) e **Registro do D7** (`claude/d7-registro-agentes` da249c4,
  REGISTRO-AGENTES/2, inteiro ou resumido): entram pela ponte com `data-maestro` e `data-registro` (ver INTEGRACAO.md).
  Saída de simulação aparece sempre como "simulação" (selo, fonte e motivo); o painel só mostra: nada é distribuído.
- **SOL v16**: `integracao/sol-v16-acompanhamento.patch` (+1 linha, base `claude/d7-sol-v16` 272b2e9) e ensaio próprio.
- **Correção de largura (A-1)** testada em ramo isolado: `claude/d6-correcao-largura-gestao` (ver `aprovacao-visual/correcao-largura/LEIA-ME.md` lá).

## Ajustes de 21/12 à tarde (Joana, depois da conferência no Galaxy Tab)
A estrutura 4×2 foi mantida.
- **Cinco situações separadas**, cada uma com cor, ícone e contorno próprios (não dependem só da cor), nos cartões e nos filtros com contagem:
  `● Trabalhando agora` (ordem em execução com registro do próprio desenvolvedor nas últimas 12 h) ·
  `✓ Última atividade comprovada` (registro próprio nas últimas 12 h, sem ordem em execução agora) ·
  `◎ Disponível para novas ordens` (só quando uma fonte afirma; sem afirmação aparece "não informada") ·
  `! Impedido` (ordem impedida sem evidência de vencimento) ·
  `? Sem informação atual` (nenhum registro recente; não quer dizer parado).
  A situação principal é uma só (trabalhando > impedido > comprovada > sem informação); a disponibilidade fica ao lado.
- **Textos sem corte**: cada linha do cartão tem formas completas da mais longa para a mais curta (por exemplo
  "há 5 h · repositório (21/12 00:08)" → "há 5 h · repositório" → "há 5 h · ramo") e só resume em palavra inteira quando nenhuma cabe;
  o texto inteiro fica no toque longo (title) e no detalhe. Se o cartão ainda não couber, cedem espaço, nesta ordem: aprovação,
  atualizado, impedimentos, atividade, especialidade. D1 ganhou especialidade curta no cartão ("Programação PTS: Central e MCP");
  a completa continua no detalhe. Teste: nenhum cartão transborda no Galaxy Tab deitado, no Dell e dentro do Estúdio, com dados reais e fictícios.
- **Atualização automática configurável** no próprio quadro: desligada, 1, 2, 5 ou 15 min (fica no aparelho). Cabeçalho com o
  horário da última leitura ("Lida 21/12 13:05 · há 2 min", atualizado a cada 15 s). **Alerta de dados antigos** quando a última leitura
  passa do limite (o maior entre `data-antigo`, padrão 10 min, e 2 intervalos). Se a Central falhar numa atualização, o quadro mantém a
  última leitura boa e avisa a falha; não apaga os cartões.
- **Impedimento vencido só com evidência** (o tempo passar, sozinho, não basta):
  V1 a tarefa está encerrada no registro do PTS; V2 outra ordem que cita o código do impedimento foi concluída pelo próprio agente depois
  dele; V3 a condição era temporária da Central (validade insuficiente, intervalo mínimo, teto de 24 h) e o agente voltou a trabalhar
  depois da liberação ("libera às …" é lido no horário da Bahia). Os vencidos saem da contagem e aparecem no detalhe com a evidência;
  os temporários cuja liberação passou sem retomada continuam atuais, com nota. Na leitura real de 21/12: D1 9 atuais (2 vencidos), D3 0 atuais (3 vencidos).

## Regra: sem atualização não quer dizer parado
- Nenhum rótulo do painel diz "parado" por falta de registro. O painel diz **há quanto tempo** não há registro e **de onde** veio o último sinal.
- "Parado" só aparece num selo à parte, **"Central: parado"**, quando a própria Central marcou o agente assim pela detecção de batimento, citando a fonte.
- O **batimento automático** (endpoint do agente respondendo) aparece no detalhe, mas não conta como atualização de trabalho.
- Execução além do prazo do registro aparece como "além do prazo previsto": pede conferência, não indica parada.
- Ordem pendente com canal desligado aparece como **"ordens não entregues"**: o desenvolvedor não foi avisado.
- Quem não tem canal na Central (hoje D4 a D8) aparece como **"fora da Central"**, com o sinal do repositório. Ordens, impedimentos e aprovações deles ficam "não registrado na Central", nunca zero.

## Reaproveitamento, sem duplicar
- **Central** (`atividade.html`, `/pts/v1/painel/central`): mesmas rotas, mesmos estados e a mesma limpeza de cifra. O painel não emite, cancela nem retoma ordem: quem age continua sendo a Central.
- **Registro de Agentes do D7** (`claude/d7-registro-agentes`, `registro-agentes/agentes/*.json`): o painel só lê `id`, `apelido`, `papel` e `situacao`. Não copia nem cria cadastro. Quando o D7 publicar o registro, basta `data-registro` apontar para um JSON com esses campos.
- **Vista "Agentes" e "Inteligências artificiais" do Estúdio**: continuam como estão. O painel lê o mesmo `/pts/v1/painel/resumo`.
- **Tela "Aprovações"**: mesma regra de "teste técnico" (`aprovacoes_classe`).
- **Visual**: variáveis, cartões, selos, filtros e KPIs da SOL v15 (copiados do `index.html`, sem CSS novo no Estúdio).
- **Diagnóstico do D5** (`solutions-tests` 68cd5c4, incluir D4..D8 no Maestro): quando D4–D8 ganharem canal, eles passam sozinhos para "na Central", sem mudar o painel.

## Arquivos
| Arquivo | O que é |
|---|---|
| `acompanhamento-core.js` | Núcleo sem dependências: `montar(entrada)` junta as fontes e aplica as regras. Funciona no navegador e no Node. |
| `index.html` | O quadro. No Estúdio recebe os dados da ponte (nunca o token). Fora dele, lê `instantaneo-real.js` (prévia) ou o exemplo fictício. |
| `acompanhamento-no-estudio.js` | Ponte de 1 linha: item "Acompanhamento D1–D8" no menu de gestão, logo após "Desenvolvimento". |
| `previa-estudio.html` | Moldura da prévia (topo e menu da v15, ilustrativos). |
| `gerar-instantaneo.mjs`, `montar-previa.sh` | Geram a prévia privada com dados reais. O instantâneo **não vai para o repositório** (o `solutions-estudio` é público). |
| `teste/` | `acompanhamento.test.cjs` (17), `acompanhamento-e2e.mjs` (9, Chromium: Galaxy Tab paisagem/retrato, Dell notebook/tablet, SOL v15 integrada), `mutacoes.mjs` (24/24), `exemplo-ficticio.js`. |
| `integracao/` | Pacote do D7: patch de 1 linha, ensaio, proposta de correção do achado A-1. Ver `INTEGRACAO.md`. |
| `saidas/` | Telas dos testes (dados fictícios) e saídas do ensaio. |

## Rodar
```
node --test aprovacao-visual/acompanhamento/teste/acompanhamento.test.cjs
node --test aprovacao-visual/acompanhamento/teste/acompanhamento-e2e.mjs        # SALVAR_IMAGENS=1 grava saidas/*.png
node aprovacao-visual/acompanhamento/teste/mutacoes.mjs
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v15-acompanhamento.sh
bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh
```

## Limites conhecidos
- No Estúdio, o sinal do repositório vem da atividade **pública** do GitHub (`/repos/…/activity`, sem credencial, 60 leituras por hora, guardada 5 min). O `solutions-tests` é privado: o D5 só aparece com sinal no Estúdio quando houver leitura autenticada (decisão do D7/Renato). Na prévia, os dois repositórios foram lidos.
- A rota `/pts/v1/painel/central` é pedida com `dias=30`; se o servidor recusar, a ponte cai para `dias=7` (o que a Central usa hoje).
- Fuso: horário da Bahia, como na Central.
