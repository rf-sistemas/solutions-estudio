# Acompanhamento dos desenvolvedores D1–D8 (D6, 21/12/2026)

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
```

## Limites conhecidos
- No Estúdio, o sinal do repositório vem da atividade **pública** do GitHub (`/repos/…/activity`, sem credencial, 60 leituras por hora, guardada 5 min). O `solutions-tests` é privado: o D5 só aparece com sinal no Estúdio quando houver leitura autenticada (decisão do D7/Renato). Na prévia, os dois repositórios foram lidos.
- A rota `/pts/v1/painel/central` é pedida com `dias=30`; se o servidor recusar, a ponte cai para `dias=7` (o que a Central usa hoje).
- Fuso: horário da Bahia, como na Central.
