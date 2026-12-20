# Demanda nº 20 · Desenvolvimento integral pelo Solutions Estúdio · Primeira missão

**De:** Desenvolvedor 8 (D8) · **Para:** Joana, coordenação geral · **Data:** 20/12/2026
**Ramo:** `claude/d8-estudio-integral` do `rf-sistemas/solutions-estudio`, pasta `estudio-integral/`. Sem merge.
**Nada foi alterado** em produção, permissões, credenciais, banco real, funções no ar ou código dos demais agentes. Não houve implantação nem despesa. O protótipo usa só dados fictícios e não chama rede.

Legenda: **[LIDO]** conclusão tirada do código do repositório · **[TESTADO]** executado nesta sessão, com saída anexada · **[PROPOSTA]** ainda não existe.

---

## 1. Funcionalidades existentes, tela por tela [LIDO]

Base: `main` (a32662d, tela **SOL v9**, que tem o mesmo conteúdo da v8.1) e `entrega/k4k2a3-f2` (**ec0bc55**, tela **SOL v10**, preparada e **não publicada**).

| Tela (arquivo) | O que já faz | Observação para o desenvolvimento integral |
|---|---|---|
| **Entrar** (`index.html`, login) | Usuário e senha (Supabase Auth), "esqueci a senha", troca obrigatória de senha, modo demonstração. Login por usuário separado do e-mail real (NZ1PNT). | Só entra quem está em `operadores`. Não existe papel por projeto. |
| **Topo** | Menu retrátil, busca global, botão Painel de homologação, modo apresentação, estado do Motor, avatar com Perfil (senha, configurações, sair). | Reaproveitar sem mudança. |
| **Menu lateral** | Lista de projetos ativos + 12 áreas de gestão com contadores. | O projeto SOL só aparece para o operador. Lista igual para todos. |
| **Conversa** (área central) | Pedido por texto, anexos (arquivo, câmera, galeria), voz do navegador, escolha da IA (Automático, Motor, Joana desligada, IA Própria), histórico de conversas, nova conversa, linha de passos. | **Joana aparece desligada**: "depende da ponte de chat". O pedido vai ao **Motor pago**, exceto no SOL v10, que vai ao PTS. |
| **Painel Desenvolvimento** (ao lado da conversa) | Abas Prévia (iframe), Código (com busca e download), Arquivos, Agentes, Versões. Aprovar e publicar do Motor (merge no main do cliente). | Na v10, no projeto SOL: estado da tarefa, entrega reconferida no GitHub, parecer do D3, **aprovação por passkey presa ao commit**, publicação travada. |
| **Painel geral** | KPIs: precisam de você, em desenvolvimento, agentes disponíveis, custo de IA no mês; saúde (auditorias, testes, cadeia de decisões). | Visão única do Renato; não separa por pessoa. |
| **Projetos** | Lista, novo projeto, editar, arquivar (repo, arquivo principal, site, cor, sigla). | Falta "membros do projeto". |
| **Conversas** | Todos os pedidos de todos os projetos, filtro por projeto. | Sem filtro por pessoa. |
| **Inteligências artificiais** | Motor, Joana (estado do conector MCP e últimas chamadas), IA Própria, D1, revisor automático, D3; propostas enviadas pela Joana. | Só leitura. |
| **Desenvolvimento** | Pedidos do Motor (ramo, situação) e tarefas PTS dos agentes. | Base do "Acompanhar". |
| **Auditoria / Testes** | Achados do D3 e execuções registradas. | Só leitura. |
| **Aprovações** | Decisões dos agentes (aprovar, rejeitar, cancelar, liberar), classificação "é teste técnico", versões do Motor para publicar. | Decisão só do Renato. |
| **Infraestrutura / Custos** | Itens com custo e vencimento; IA hoje e no mês, uso por modelo, PTAX. | Custo não é atribuído a pessoa nem a demanda. |
| **Equipe e permissões** | Operadores, acessos MCP da Joana, agentes com credencial. | **Só mostra.** A tela diz que a edição "vem numa próxima etapa com dupla confirmação". |
| **Configurações** | Preferências da tela. | — |
| **Painel de homologação** (`homologacao.html`, hml 8.1) | Decisões abertas, agentes, tarefas, andamento, entregas e evidências, conversa com os agentes, chave de decisão (passkey). | Já é o "acompanhar" do PTS. |
| **Central de Acionamento** (`atividade.html`, cen 6) | Janela de acionamento, nova ordem assinada, canais dos agentes, delegação e chaves, alertas do vigia, credencial do D2, atividade real. | É o Maestro. **Não mexer.** |
| **Credencial de agente** (`credencial.html`) | Entrega cifrada de credencial. | Não entra no Estúdio integral. |
| **Redefinir senha / Autorizar acesso** | Recuperação em dois passos; consentimento OAuth da Joana (MCP). | Reaproveitar. |

**Servidor que já existe [LIDO]:** `estudio-motor` (abrir, pedido, continuar, aprovar, custo), `estudio-painel` (projeto_salvar, classificar, anexos, código), `mcp-estudio` da Joana (visao_geral, registrar_demanda, demanda_detalhe, comentar_demanda, regras, achados, pts_criar_tarefa, pts_comentar, pts_caixa, decisões) e `pts-hml` (tarefas, eventos, caixa, decisões, ordens, central, custódia). Na ec0bc55 a `pts-hml` v2.14 tem ainda `POST /painel/pedido-sol`, `GET /painel/sol/{tarefa}` e `POST /painel/sol/{tarefa}/aprovacao`.

## 2. Trabalhos anteriores reaproveitados (não repetir)

| Trabalho | O que entrega | Como entra aqui |
|---|---|---|
| **SEW4K2EM** (`entrega/ord-20261214-sew4k2em`, 4b6eea6) | Fila por agente (uma sessão por vez, retry 1-2-4 min, idempotência, recusa nunca silenciosa, eventos com cadeia de hash), comunicação central↔agente com confirmação, painel de eventos, proposta de autorização 24 h. | Regra da fila e da cadeia usada no protótipo. A versão SQL continua pendente (P1 do próprio relatório). |
| **VJFB9R** (piloto SOL, ORD-20261218-802LWDAQ, ef7ae54) | Núcleo do fluxo pedido → tarefa SOL → D1 → entrega → aprovação humana; lacunas F1 a F6; proposta de menor privilégio. | É o mapa de lacunas de partida. F1, F2, F5 e F6 foram depois implementados na ec0bc55. |
| **K4K2A3 / ec0bc55** | pts-hml v2.14 (pedido SOL idempotente, situação reconferida no GitHub, parecer só do D3 no formato `[D3] PARECER/1`, aprovação por passkey presa ao commit), Motor recusa SOL, P-3 v3 (só o painel cria tarefa sol), tela SOL v10. Nada aplicado. | **É a espinha do desenvolvimento integral.** O que falta é generalizar de "projeto sol, só o Renato" para "qualquer projeto, várias pessoas". |
| **DEV102** (solutions-tests, `claude/d8-laboratorio-maestro`, 0474734) | Laboratório do Maestro; D1 sozinho fecha ~82% de 8 h com 1,5 trabalho/h; revisor é gargalo. | Dimensiona a capacidade para 10 pessoas (seção 6). |

## 3. Fluxo completo e o que existe em cada passo

| Passo | Existe hoje | Falta |
|---|---|---|
| 1. Selecionar projeto | Menu de projetos (todos veem todos). | Lista filtrada por **membro do projeto**. |
| 2. Conversar com a Joana | Joana só pelo ChatGPT (MCP). Na tela ela aparece **desligada**. | Canal da Joana dentro do Estúdio (decisão na seção 4). |
| 3. Enviar demanda | `demandas` (registrada pela Joana via MCP) e pedido SOL idempotente (ec0bc55). | Demanda com **autor, critérios de aceite e pedido_id** para qualquer projeto; envio pela tela. |
| 4. Emitir ordem | ORD/1 assinada pelo Renato na Central, dentro de JANELA/2. | Botão "Emitir ordem" a partir da demanda, que leva à Central já preenchida. **Sem mudar a Central.** |
| 5. Acompanhar | Painel de homologação, tarefa PTS, `GET /painel/sol/{tarefa}`. | Visão por demanda (fila do agente, fase, ciclo) para o funcionário do projeto. |
| 6. Visualizar entrega | Prévia do Motor (iframe) e, na v10, entrega reconferida no GitHub com link de comparação. | Prévia de entrega por ramo `entrega/ord-*` para os demais projetos. |
| 7. Solicitar correções | Nota ao agente pelo painel. | **Ciclo de correção ligado à demanda** (nova ordem, novo ramo, novo commit, mesmo histórico). |
| 8. Testar | Testes do agente e do D3. | **Teste humano registrado** por critério de aceite, preso ao commit. |
| 9. Aprovar | Passkey do Renato presa ao commit (v10, só SOL). Publicar travado. | Generalizar a aprovação para todos os projetos, exigindo parecer do D3 **e** teste humano do mesmo commit. Publicar continua do Renato. |

## 4. O que falta exatamente para o primeiro desenvolvimento integral

Escopo mínimo proposto: **um funcionário fictício, um projeto interno de teste, uma demanda pequena, até a aprovação do commit, sem publicar.**

**Depende de decisão ou ação do Renato (nada disso foi feito):**
- **I-1.** Parecer do D3 e aceite da ec0bc55; implantar a pts-hml v2.14 e o estudio-motor com o bloqueio do SOL; publicar a SOL v10.
- **I-2.** Escopo dos emissores (`proposta-escopo-sol.sql`, `proposta-escopo-d3-sol.sql`, P-3 v3). O d3-hml expirava em 19/12/2026 23:59; **conferir a validade antes**.
- **I-3.** Canal da Joana dentro do Estúdio. Três caminhos:
  - **A (sem custo novo, recomendado para o primeiro ensaio):** a conversa fica gravada na demanda; a Joana lê e responde pelo conector MCP que já existe (`demanda_detalhe`, `comentar_demanda`). Ainda é assíncrono: a Joana responde quando a sessão dela roda.
  - **B (tempo real, com custo):** Joana por API dentro do Estúdio. Exige provedor pago, chave e teto de custo.
  - **C:** rotina agendada que leva as conversas novas à Joana. Depende do que o ChatGPT permite agendar; não verificado.
- **I-4.** Criar logins individuais para funcionários (hoje só há operador e o Renato decide tudo).

**Precisa desenvolver [PROPOSTA]:**
- **D-1.** Membros por projeto e papéis (dono, coordenação, desenvolvimento, teste, leitura), com RLS no banco.
- **D-2.** Generalizar `pedido-sol` para `pedido` de qualquer projeto, com autor, critérios de aceite e `pedido_id`.
- **D-3.** Ciclos de correção e teste humano presos ao commit.
- **D-4.** Tela de demanda e de acompanhamento por pessoa (o protótipo é a referência).
- **D-5.** Custos por demanda, por projeto e por pessoa (acionamentos e revisões), com teto por projeto.
- **D-6.** Edição de equipe e permissões com passkey e histórico.

## 5. Proposta de interface (computador e tablet)

Protótipo navegável: `estudio-integral/prototipo/index.html` (abre direto no navegador; dados só no próprio navegador). Mesma identidade da SOL v10: topo em degradê noite→marinho→azul, menu lateral branco, cartões, selos, conversa em bolhas e painel ao lado.

- **Computador (> 1280 px):** menu de projetos e áreas | conversa com a Joana | painel do trabalho (abas Trabalho, Entrega, Teste, Todos do projeto), lado a lado.
- **Tablet (1024 px):** menu em ícones (abre por cima com ☰); o painel do trabalho vira gaveta com ✕; botões com pelo menos 44 px de altura.
- **Linha do tempo de 9 passos** em cada demanda: Projeto, Joana, Demanda, Ordem, Execução, Entrega, Correção, Teste, Aprovação.
- **Botões que a pessoa não pode usar ficam desligados com o motivo** ("Só o Renato assina a ordem"). Publicar aparece só como aviso de bloqueio.
- Áreas novas: Início por pessoa, Demandas, Acompanhar entregas (fila de cada agente e revisão do D3), Aprovações, Equipe e permissões (matriz pessoa × projeto), Custos (por projeto e por pessoa), Histórico e responsabilidades (cadeia de eventos, inclusive recusas).

Imagens em `estudio-integral/imagens/` (01 a 06).

## 6. Arquitetura para até 10 funcionários simultâneos [PROPOSTA]

**Mesma base, sem infraestrutura nova:** o Supabase do Estúdio, as funções que já existem e o PTS. Nenhum serviço pago novo no caminho A.

| Tema | Proposta |
|---|---|
| **Login individual** | Um usuário por pessoa no Supabase Auth (reusa a tela e as regras da NZ1PNT). A tabela `operadores` vira `pessoas` (id, nome, cargo, ativo). Renato continua o único com passkey de decisão. |
| **Permissões por projeto** | `projeto_membros(pessoa, projeto, papel)`. Toda leitura e gravação passa por RLS que confere a participação. O papel decide as ações (matriz do protótipo, `PODE` em `fluxo-core.js`). |
| **Isolamento de arquivos** | Anexos e prévias no storage com prefixo `projeto/<id>/` e política por membro. Código em repositório próprio de cada projeto (`projetos.repo`); o agente só grava em `entrega/ord-*`. |
| **Conversas** | `mensagens` ganha `pessoa`; cada conversa pertence a (projeto, pessoa) e pode ser compartilhada com o projeto. Nada cruza projeto. |
| **Histórico e responsabilidades** | Cada ação registra quem fez, quando e o estado de antes e depois, em cadeia de hash (como `pts_hml.eventos` e o `fila-core.mjs`). Recusas também. |
| **Custos** | Cada ordem soma acionamentos à demanda, ao projeto e ao autor. Teto por projeto recusa a ordem que estoura. Teto financeiro US$ 0 até decisão contrária. |
| **Concorrência** | Até 11 sessões abertas: 10 funcionários + o Renato (2ª missão; antes eram 10). O protótipo recusa a 12ª. O limite real não é de pessoas, é de **agentes**: fila por agente, uma sessão por vez (SEW4K2EM). |
| **Ordens** | O Estúdio **prepara** a ordem; a assinatura e a janela continuam na Central (Maestro), sem mudança. |
| **Capacidade** | Pelo DEV102, o D1 sozinho atende ~1,5 trabalho/h com ~82% de conclusão em 8 h. Dez pessoas exigem mais executores, prioridade por projeto e cota por pessoa. Dimensionar no laboratório antes de abrir para todos. |

## 7. Cronograma por etapas

| Etapa | O quê | Situação | Depende de |
|---|---|---|---|
| **E0** | Login, conversa, painel, prévia, aprovações, PTS, Central, ORD/1, JANELA/2, pedido SOL, aprovação por commit | **Já existe** (parte só no ramo ec0bc55) | — |
| **E1** | Aplicar K4K2A3 (pts-hml v2.14, Motor sem SOL, SOL v10, escopos) | **Integrar** | Parecer do D3 + Renato (I-1, I-2) |
| **E2** | Pessoas, membros por projeto, RLS, login individual, tela de equipe editável | **Desenvolver** (D-1, D-6) | E1; Renato cria os logins (I-4) |
| **E3** | Demanda de qualquer projeto (generalizar pedido-sol), critérios de aceite | **Desenvolver** (D-2) | E2 |
| **E4** | Acompanhar, entrega, correção em ciclos, teste humano, aprovação geral | **Desenvolver** (D-3, D-4); prévia e aprovação **integram** a v10 | E3 |
| **E5** | Canal da Joana (caminho A) | **Integrar** o MCP que existe | Decisão I-3 |
| **E6** | Custos e responsabilidades por pessoa | **Desenvolver** (D-5) | E2 |
| **E7** | Ensaio: primeiro desenvolvimento integral (1 pessoa fictícia, 1 projeto interno, até a aprovação do commit) | Prova | E1 a E5 |
| **E8** | Abrir para até 10 pessoas, com capacidade dimensionada | Expansão | E7 + laboratório |

Cada etapa sai em ramo próprio, com parecer do D3 antes de qualquer aplicação pelo Renato. Não estimei prazos em dias: dependem das janelas e dos pareceres.

## 8. Atividades que podem ser distribuídas sem interferir no Maestro

Nenhuma delas toca `atividade.html`, Central, JANELA/2, ORD/1, MAESTRO/1, ponte ou canais.

| Atividade | Sugestão | Por quê |
|---|---|---|
| SQL de pessoas, membros e RLS, com testes PG16 e mutações | **D7** | Já trabalha isolamento (`claude/d7-isolamento`). |
| Tela de demanda, acompanhamento, teste e equipe a partir do protótipo | **D1** | Fez SOL v10 e NZ1PNT; conhece a tela. |
| Generalizar `pedido-sol` → `pedido` (pts-hml), sem mexer em ordens | **D1** ou **D4** | Rota já existe na ec0bc55. |
| Suíte de validação ponta a ponta (tela + rotas) | **D5** | Valida entregas de outros (`claude/d5-validacao-*`). |
| Auditoria de cada etapa | **D3** | Regra do projeto. |
| Dimensionar 10 pessoas no laboratório (filas, cotas, executores) | **D8** | Laboratório DEV102. |
| Canal da Joana pelo MCP (caminho A) | **D1** com a Joana | Ferramentas já existem no `mcp-estudio`. |
| IA Própria no Estúdio | **D2**, depois do Dell | Fora do caminho crítico. |

## 9. Protótipo e provas [TESTADO]

- `prototipo/fluxo-core.js`: núcleo do fluxo (estados, papéis, isolamento, fila por agente, teto, cadeia de eventos). Publicar sempre bloqueado.
- `prototipo/dados-ficticios.js`: 11 pessoas, 5 projetos e 3 agentes, todos inventados.
- `teste/fluxo.test.cjs`: **22/22** (`node --test estudio-integral/teste/fluxo.test.cjs`).
- `teste/mutacoes.sh`: **16/16** regras desligadas foram pegas. Na primeira rodada M03, M04 e M06 escaparam; F21 e F22 foram acrescentados e passaram a pegá-las.
- `teste/tela-e2e.mjs`: **10/10** no Chrome headless, inclusive o ciclo completo pela tela (teste falha → correção → ciclo 2 → aprovação), escape de HTML e tablet.
- Saídas em `estudio-integral/saidas/`.

**Limites:** a Joana, o agente e o D3 são simulados por botões. A passkey é simulada. O protótipo não demonstra integração real nem autonomia; mostra o fluxo e as regras.

## 10. Volta

Nada foi aplicado. Para descartar: apagar o ramo `claude/d8-estudio-integral`. O `main` não foi tocado.
