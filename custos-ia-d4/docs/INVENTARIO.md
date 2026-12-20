# Inventário dos controles de custo de IA existentes (itens 1 e 2 da Demanda 20)

Levantado em 20/12/2026, só leitura, nos três repositórios autorizados. Nada foi alterado em componente de outro agente.
Bases lidas: `solutions-estudio` main `aba1ad3` (e o ramo de auditoria `claude/d4-joana-estudio-maestro` `be0b5be`, sem tocar);
`ia-propria-solutions` `marco/v0.1.28` `31fade3`; `solutions-tests` `claude/d8-laboratorio-maestro`.

## 1. O que já existe e funciona (reaproveitar, não duplicar)

| # | Onde | Quem fez | O que faz | Limite real? |
|---|---|---|---|---|
| E1 | Estúdio `supabase/schema.sql`: `uso_ia`, `ia_precos`, `cotacao_dolar` | D1 (SOL v1) | O Motor grava cada chamada (pedido, modelo, tokens com cache). Dólar pela PTAX do Banco Central, gravada no dia | Não: só registra |
| E2 | Estúdio `estudio-motor` → `custo()` | D1 | R$ e US$ do dia e do mês, só do Motor | Não |
| E3 | Estúdio `ia_alerta` (`limite_reais` = 300, `avisado_mes`) | D1 | Declara um limite mensal de R$ 300 | **Não**: nada lê `avisado_mes`, nada avisa, nada bloqueia. `estudio_custo` só devolve o número |
| E4 | Estúdio `mcp_joana.sql` → `estudio_custo(ini, fim)` | D1/D7 | Custo por modelo no período, usado pelo MCP da Joana | Não |
| E5 | Estúdio `infra_itens.custo_mensal_reais` e tela **Custos** (`index.html`, `VISTAS.custos`) | D1/D6/D7 | Infra por mês; IA do dia e do mês (só Motor); uso por modelo | Não |
| E6 | Central `pts_hml_v3.sql` (E-M7): `teto_usd_tarefa` + `custo_usd` por tarefa | D1 | Ao passar do teto, trava a tarefa e abre decisão `limite_custo` | Sim, **depois** do gasto (soma o evento `custo`; não reserva antes) |
| E7 | Central `pts_hml_janela2_g1eb1t.sql` (JANELA/2) | D1 | Por agente: `teto_24h` de acionamentos, `custo_brl_acionamento`, `orcamento_brl_24h`; janela assinada pelo Renato | Sim, mas conta **acionamentos**, não tokens. Hoje custo e orçamento = 0 para todos |
| E8 | IAP `_shared/precos.ts` (`IA_PRECOS` no cofre) | D2 | Custo real e **custo máximo antes** da chamada; modelo externo sem preço não é chamado | Sim |
| E9 | IAP migrations 0004 e 0009 (`ia_orcamento_reservas`, M-03, B-04) | D2 | **Reserva atômica** do pior caso; teto por tarefa (US$ 2) e por dia (US$ 5); retorno incerto conta pelo pior caso | Sim, o melhor mecanismo existente |
| E10 | IAP `_shared/roteador.ts` | D2 | `auto` = local → remoto → externo; dado sensível só local, sem troca silenciosa | Seleção por **rota**, não por complexidade/custo |
| E11 | IAP `estacao/nucleo/custos.mjs` + `roteamento.mjs` | D2 | Tetos por mensagem/sessão/dia (todos 0 = sem despesa), disjuntor, externo desligado por padrão | Sim (bloqueia tudo que é pago) |
| E12 | IAP `ia_participacao`, `ia_custo_diario` | D2 | Meta de 25 % (em quantidade de tarefas aprovadas) e custo por dia da IAP | Mede %, **não mede R$ economizado** |
| E13 | IAP `docs/implantacao.md` | D2 | Custos de referência de infra (Supabase, VPS, GPU, servidor próprio R$ 35–50 mil) | — |
| E14 | Lab do D8 (`laboratorio-maestro/nucleo/central.mjs`) | D8 | Simula o saldo da JANELA/2 com orçamento | Fictício |
| E15 | D7 `registro-agentes/ISOLAMENTO-GITHUB.md` | D7 | Custos do GitHub Team (US$ 4/usuário) | Não é IA |

## 2. Lacunas encontradas

| # | Lacuna | Risco | Evidência |
|---|---|---|---|
| L1 | **O Motor do Estúdio não tem teto nem bloqueio.** Modelo fixo `claude-sonnet-5-5`, `max_tokens` 8.000, até **60 voltas** por pedido e 3 tentativas por volta | É o único gasto pago que já pode estar ativo no HML. Pior caso de um pedido só em saída: 60 × 8.000 tokens × US$ 10/M = **US$ 4,80 ≈ R$ 27**, mais a entrada que cresce a cada volta | `supabase/functions/estudio-motor/index.ts` linhas 18, 87, 135–137 |
| L2 | O limite de R$ 300 (`ia_alerta`) não tem efeito | Falsa sensação de controle | E3 |
| L3 | Nenhum registro tem **funcionário, cliente, demanda e ordem** juntos | Não dá para cobrar por cliente nem limitar por pessoa | `uso_ia` só tem `pedido` e `modelo`; IAP tem `tarefa`; Central tem `tarefa` |
| L4 | **Três tabelas de preço** separadas (`ia_precos` do Estúdio, `IA_PRECOS` da IAP, catálogo da Estação) | Já divergem: o catálogo da Estação e o exemplo do `precos.ts` usam **US$ 0,25/2,00** para o gpt-5.4-mini; a tabela oficial em 20/12/2026 é **US$ 0,75/4,50** (3× e 2,25×). O próprio `docs/implantacao.md` da IAP já usa 0,75/4,50 | `estacao/nucleo/catalogo.mjs` linha 18; `_shared/precos.ts` linha 2 |
| L5 | Teto da Central é depois do fato | A chamada que estoura já foi paga | E6 |
| L6 | Não existe autorização **por funcionário** para serviço pago | Quem tem acesso ao Motor gasta sem limite próprio. A guarda do Motor da minha entrega `be0b5be` (passkey para **ativar**) não limita o **gasto** | E1, L1 |
| L7 | Economia em R$ não é calculada em lugar nenhum | Não há como comprovar retorno da IA própria | E12 |
| L8 | Seleção de IA não olha complexidade nem preço | Tudo do Motor vai para o modelo mais caro | E10; `index.html` `IAS` (auto = Motor) |

## 3. Conclusão para não duplicar

- O mecanismo de **reserva atômica do pior caso** do D2 (E9) é o certo e foi **copiado como princípio**, não como código, para um
  livro único com todas as dimensões. O protótipo não substitui a reserva da IAP: na integração, a IAP continua reservando no
  banco dela e **espelha** o lançamento no livro único (plano, fase F4).
- A **PTAX** do D1 (E1) é a fonte do câmbio; a JANELA/2 (E7) continua limitando acionamentos; o livro novo limita **dinheiro**.
- A tela **Custos** (E5) é do D6/D7: o protótipo só entrega o **contrato de dados** que ela poderá ler.
