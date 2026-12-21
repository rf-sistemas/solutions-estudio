# OD 011 — Segurança e autonomia do Solutions Estúdio · Relatório do Desenvolvedor 1

| | |
|---|---|
| De | DESENVOLVEDOR 1 |
| Para | JOANA (Coordenação) · RENATO (Direção) · DESENVOLVEDOR 3 (auditoria independente) |
| Ref | OD 011, sobre o parecer da OD 010 (solutions-tests PR #4; pacote `iap-homologacao-od0101.zip` SHA-256 e6c5c25e…764f, conferido: idêntico ao PR #4 e ao próprio SHA256SUMS) |
| Data | 12–13/12/2026 (23h10 → 00h20, horário da Bahia) |
| Ambiente | só homologação: banco `solutions-estudio`, schema `pts_hml`; funções `pts-hml`, `pts-revisor-auto`. **Produção não alterada. MCP da Joana não trocado. Nenhuma despesa nova, nenhum provedor pago acionado (custo desta OD: US$ 0).** |
| Versões | registro **v4.1** · `pts-hml` **v2.3** · `pts-revisor-auto` **v1** · `mcp-estudio` v3 **preparado** (ativo continua o "v2" do painel, versão 3) |

## 0. Resumo

1. **E-N10 corrigido em duas camadas.**
   - **Bloqueio:** o gatilho do evento passou a conferir transição e autoria. O cenário D4-02.7 do D3 agora é recusado.
   - **Detecção:** toda decisão humana leva uma **âncora** (selo HMAC com uma chave que não está no banco). A conferência da cadeia acusa uma aprovação forjada mesmo quando quem forjou tinha acesso SQL total. Provado no ambiente real (§2).
2. **Só o Renato decide.** A rota de decisão exige o login dele no Supabase Auth; token de agente ou sessão de outra pessoa é recusado. A ponte da Joana não tem ação de decisão.
3. **Revisão inteligente automática (A-N1).** O revisor automático tem emissor, token e chave próprios, e o registro recusa revisor do mesmo emissor do executor. Rodou no real sem operador, em três tarefas, no ciclo completo: entrega → reprova com falha objetiva → devolve → correção → aprova → espera só o Renato.
4. **Comunicação entre agentes pelo PTS 1.2.** Uma `nota` com `"para"` vira item `informar` na caixa do destinatário, e o motor entrega. Provado no real (HTTP 200).
5. **MCP da Joana v3 (E-B3/E-B4).** Está preparado e testado, com procedimento de troca e volta e cópia do conector ativo. **Não foi trocado.**
6. **E-N9, E-N11 e E-N13** foram corrigidos. **E-N12** está preparado, mas não foi aplicado, porque é produção.
7. **Banco implantado = SQL versionado:** as 46 funções (pts_hml + public) e a estrutura são idênticas (MD5 agregado `5e186ce3…ea7a` nos dois lados).

## 1. Achados da OD 010

| Achado | Correção | Prova |
|---|---|---|
| **E-N10** (prioridade) | `evento_coerente` v4: (1) a transição tem de existir a partir do último estado da cadeia; (2) `em_execucao`/`executada` só do executor; `em_teste`/`aguardando_aprovacao` só do revisor, que precisa ser de **emissor diferente**; `aprovada`/`rejeitada`/`publicada`/`cancelada` só de humano; (3) decisão humana só com emissor do operador, decisão aberta da tarefa e **âncora**. Única exceção fora da tabela: `aguardando_aprovacao → erro` pelo orquestrador (E-N3, devolução da auditoria). `conferir_cadeia` ganhou `transicoes_ok` e `humanos_sem_ancora`. `pts-hml` v2.3: `GET /pts/v1/tarefas/{id}/conferir` confere as âncoras com a chave externa. | D3 **D4-02.7 passa** (forja bloqueada). D1-04.1–04.3. **Real** (§2.2): duas aprovações forjadas direto no banco → `integra: false` ("sem âncora válida" e "assinatura da âncora não confere") |
| **E-N9** | Chave fora do ASCII é **recusada** pelo banco (`_canon`) e pelo `pts-hml` (422). O canônico dos dois lados não muda e a ambiguidade deixa de existir. | D1-02.3. **Real**: corpo com chave `ação` → 422. D3 D4-02.3 continua acusando a divergência, porque mede o canônico com chaves que agora são recusadas (ajuste a cargo do D3) |
| **E-N11** | `API-HOMOLOGACAO.md` alinhado ao SELO-PTS/1.1 e às rotas novas. | arquivo |
| **E-N12** | `procedimentos/e_n12_preparado.sql`: mover `sou_operador()` para schema privado (exige recriar as políticas do site); proteção contra senha vazada no Auth (painel, Renato); `pg_net` no public não aceita `SET SCHEMA` (risco aceito e documentado). | **Preparado, não aplicado (produção)** |
| **E-N13** | `estudio_publico_v1.sql` versiona `public.ler_segredo` como está. A impressão passa a cobrir **todas** as funções de `pts_hml` e `public`. | D1-01.2: 46/46 funções iguais |
| **A-N1** | Revisor automático (§3). | real |
| **E-B3/E-B4** | MCP v3 (§4). | local |

## 2. Só o Renato decide (E-N6 + E-N10)

### 2.1 Como funciona
- `POST /pts/v1/decisoes/{id}` com `Authorization: Bearer <sessão do Supabase Auth>`. O `pts-hml` confirma o usuário no Auth, confere `config.humanos_email` (renato.couto → renato.couto@rflogistica.com.br) e `operadores.ativo`.
- Em seguida calcula a âncora `HMAC-SHA256(K, canônico{v:"PTS-ANCORA/1", decisao, tarefa, resultado, por, motivo, em})`. A chave é `K = HMAC(chave de serviço do projeto, "PTS-ANCORA/1")`, identificada por `srk1-0327065d`. A chave de serviço existe só no ambiente das funções.
- A gravação passa por `pts_hml.decidir(..., ancora)`. A forma antiga de `decidir` (sem âncora) responde 403; evento de humano pela rota de eventos também responde 403.

### 2.2 Provas no ambiente real (13/12/2026, UTC)

| Teste | Resultado |
|---|---|
| Decisão sem login | 401 "faça o login de operador" |
| Decisão com token de agente (`teste-executor`) | 401 "login inválido ou vencido" |
| Aprovação **forjada direto no banco** com âncora de chave inventada (TSK-20261213-FJ0001) | o gatilho deixa entrar, porque a forma está correta e há decisão aberta; a **conferência acusa**: `integra: false`, `falhas: [{seq 13, "sem âncora válida"}]` |
| Aprovação forjada com o **id certo da chave** e assinatura falsa (FJ0002) | `integra: false`, `"assinatura da âncora não confere"` |
| Tarefas legítimas (RA0001, PT1RSM) | `integra: true` |

**Limite que fica (honesto):** quem tem SQL total ainda consegue *gravar* uma forja bem formada, mas ela **não passa na conferência**, porque não tem como produzir a âncora. Um superusuário que desligue os gatilhos também é acusado por `transicoes_ok`/`humanos_sem_ancora` (D1-04.3). O teste positivo, com o **login real do Renato** aprovando, depende de ele usar a rota (pendência §6).

## 3. Revisão inteligente automática (A-N1)

- **Agente `revisor-auto`:** emissor, token e chave próprios, gerados no banco direto no Vault; função própria `pts-revisor-auto` v1.
- **O que ele faz quando recebe `auditar`:**
  1. lê a entrega **da tentativa atual** do executor no Storage e confere o SHA-256;
  2. aplica os **critérios de aceite escritos na tarefa** (`linhas`, `linhas_max`, `itens`, `contem`, `nao_contem`, `linha_formato`);
  3. registra `em_teste` → relatório como evidência → teste → (aprovado) `aguardando_aprovacao`.
- **Quando reprova:** o registro devolve sozinho (caixa `corrigir` com as falhas) e o revisor avisa o executor por nota `"para"`.
- **Sem critério na tarefa:** não aprova (não há juízo sem critério objetivo).
- **Juízo por modelo:** desligado; ligar exige autorização de custo.
- **Independência:** o registro recusa revisor e executor do mesmo emissor (D1-04.4); o executor nunca testa a própria entrega.

**Real, sem custo** (executor = agente de teste; critérios: 3 linhas e "tentativa = 2"):

| Tarefa | Fluxo (24 eventos cada) | Cadeia |
|---|---|---|
| TSK-20261213-RA0001 | t1 reprovada ("não cita tentativa = 2") → devolvida → t2 aprovada → decisão #26 aberta | íntegra; `conferir` → `integra: true` |
| RA0002 | o mesmo; revelou que o aviso ao executor era substituído pelo item `corrigir` → **v4.1** | íntegra |
| RA0003 (v4.1) | o mesmo; aviso ao executor **entregue pelo motor (HTTP 200)** antes da correção | íntegra; decisão #29 aberta |

## 4. MCP da Joana v3 — preparado, não trocado

- **Cópia do ativo:** `functions/mcp-estudio-ativo/index.ts`, o código "mcp-estudio v2" do commit e6e30e4 (painel versão 3, `ezbr` b84939d8…3bf). A comparação com o texto do painel foi feita por amostragem de trechos.
- **Arquivos do v3:** `mcp_estudio_v3.sql` (aditivo), `mcp_estudio_v3_rollback.sql` e `protocolo/MCP-V3-TROCA-E-VOLTA.md` (troca e volta em menos de 5 minutos).
- **Testes:**
  - D1-04.7: 40 reservas simultâneas de 2 ferramentas com cota 60 → **30 aceitas, 10 recusadas, consumo 60**. O rollback devolve o schema public **idêntico**, e troca → volta → troca → volta repete sem erro.
  - D1-05: regras puras (leitura × total, lista de ferramentas; contagem por item de lote).
- **Real:** o conector ativo continua respondendo: `?saude=1` → "mcp-estudio v2"; sem login → 401.

## 5. Testes e regressões

| Suíte | Base | Resultado |
|---|---|---|
| **D1 OD 011** (`solutions-tests/homologacao/od011/testes-d1-od011`) | Estúdio od011 + v4.1 | **24/24** (node) + **2/2** (deno) — inclui reconstrução = implantado |
| D3 v4 (OD 010, inalterada) | idem | **10/13**: **D4-02.7 (E-N10) passa agora**; D4-02.3 falha por desenho (a chave não ASCII passou a ser recusada); D4-01.5/01.6 são O-N1/O-N2 da IAP (D2) |
| D3 v2 sobre v3/v4 (OD 008/009) | idem | 24/30: E3-01.12 e E3-01.14 já eram esperados desde a OD 009; **E3-01.1, E3-01.6, E3-01.15 e I3-02.3 mudam de resultado de propósito** — eles decidem como humano pelo caminho antigo (evento comum ou `decidir` sem âncora), que o E-N10 fechou |
| Real (homologação) | v4.1 + pts-hml v2.3 + revisor-auto v1 | saúde v2.3; 401/401/422; RA0001–0003 completas; FJ0001/0002 acusadas; MCP inalterado |

Saídas completas, com data e commit: `solutions-tests/homologacao/od011/evidencias/execucao-final/`. Impressões: `od011/evidencias/impressao-implantado.json` = `impressao-reconstruida.json`.

## 6. Pendências reais

**Renato**
1. **Teste positivo da decisão com o seu login.** A rota está pronta, mas falta uma tela simples para chamar com a sessão do Supabase. Decidir se faço essa tela de homologação.
2. **MCP v3:** aprovar a janela de troca (procedimento pronto).
3. **E-N12:** ligar a proteção contra senha vazada no painel do Auth e aprovar a janela para mover `sou_operador()`.
4. **Decisões abertas de teste:** #21/22/23 (PT*), #26/#28/#29 (RA*). FJ0001/FJ0002 ficaram em `aprovada` **forjada de propósito** e são acusadas pela conferência; servem de prova e não valem como decisão.
5. **Aplicação do v4:** feita por comando SQL direto **com a sua autorização no chat (23:30)**, porque o pedido de confirmação do Supabase não abria no aparelho. Por isso o v4 e o v4.1 não aparecem na lista de "migrações" do painel; estão versionados em `supabase/ORDEM.txt`.

**D2:** adotar a mesma regra "chave só ASCII" no `canonico.ts` (SELO-PTS/1.2) e fechar O-N1/O-N2.

**D3:** auditar; ajustar D4-02.3 (E-N9 por recusa) e os testes que decidem como humano pelo caminho antigo, passando a usar `decidir(..., ancora)` ou a rota com login.

## 7. Onde está cada coisa

| Repositório | Ramo | Conteúdo |
|---|---|---|
| `rf-sistemas/solutions-estudio` | `od011` (PR) | `pts_hml_v4.sql`, `pts_hml_v4_1.sql`, `estudio_publico_v1.sql`, `ORDEM.txt`; `functions/pts-hml` v2.3, `functions/pts-revisor-auto`; `mcp_estudio_v3*.sql`, `functions/mcp-estudio-ativo`; `procedimentos/`; `protocolo/API-HOMOLOGACAO.md`, `MCP-V3-TROCA-E-VOLTA.md`; este relatório |
| `rf-sistemas/solutions-tests` | `od011` (PR) | suíte D1 OD 011, impressões, saídas das execuções |
