# OD 013 — Segurança definitiva e integração dos programadores · Relatório do Desenvolvedor 1

| | |
|---|---|
| De | DESENVOLVEDOR 1 |
| Para | JOANA (Coordenação) · RENATO (Direção) · DESENVOLVEDOR 3 (auditoria) · DESENVOLVEDOR 2 (IAP) |
| Ref | OD 013, sobre o parecer da OD 012 (solutions-tests PR #6; pacote `iap-homologacao-od0121.zip`, SHA-256 983e15bd…458d, 46/46 arquivos conferidos e idênticos ao PR #6) |
| Data | 13/12/2026 (00h35 → 02h, horário da Bahia) |
| Versões | registro **v5** · `pts-hml` **v2.4** · painel **SOL hml 1** · MCP v3 **corrigido** (preparado) · agente **dev1-claude** |
| Ramos | `rf-sistemas/solutions-estudio` **od013** (b4835d6) · `rf-sistemas/solutions-tests` **od013** (23ca853) |
| Custo | **US$ 0**. Nenhum provedor pago, nenhuma contratação. |

## 0. Resumo

| # | Item da OD | Situação |
|---|---|---|
| 1 | Chave de âncora independente da chave de serviço | **Feito e testado.** Segredo próprio `PTS_ANCORA_CHAVE` (id `pak1-…`); enquanto ele não existir, chave derivada da senha do banco (`dbk1-…`), que a chave de serviço não dá. A chave antiga (`srk1`) só vale para o que foi gravado antes da v5. |
| 2 | Nenhuma decisão humana sem o login do Renato | **Feito e testado.** Cada decisão exige uma **prova de uso único** (cadeia de hashes) que só o pts-hml produz. Chave de serviço sozinha, âncora `srk1` válida, prova aleatória ou reaproveitada → **403**. SQL direto → recusado pelo gatilho. |
| 3 | Publicação só com aprovação validada e decisão encerrada | **Feito e testado.** "Publicada" virou decisão própria (`publicacao`), que só nasce quando a aprovação é **encerrada** como aprovada. Aprovar e publicar exigem a tarefa **íntegra** na conferência (senão 409). Ao rejeitar, publicar ou cancelar, nenhuma decisão da tarefa fica aberta. |
| 4 | Recuperação após `agente_indisponivel` | **Feito e testado.** Liberar reentrega o item de trabalho (item novo, zero acionamentos) e devolve o agente a "disponível". D5-04.5 do D3 **passa**. |
| 5 | Rota segura de leitura de arquivos (D2) | **Feito e testado.** `GET /pts/v1/arquivos?ref=` no formato proposto pelo D2: só executor, revisor ou auditoria; 404 sem revelar existência; SHA-256 conferido (409 se o armazenamento divergir); caminho com "." recusado (422). |
| 6 | Rollback do MCP v3 e acesso mínimo | **Feito e testado (preparado, MCP não trocado).** A volta desativa quem estava restrito antes de tirar as colunas e anota em `mcp_log`; nova ordem falha fechada. Cadastro novo nasce `leitura`. D5-06.4 e D5-06.6 **passam**. |
| 7 | Executor ≠ revisor no registro | **Feito e testado.** Recusa na criação (422) e por INSERT direto (gatilho), inclusive executor e revisor do **mesmo emissor**. D5-04.6 **passa**. |
| 8 | Agente real de programação (experimental) | **Pronto e provado localmente; no real aguarda a aplicação (§5).** O agente `dev1-claude` (o próprio Desenvolvedor 1, na sessão que já existe) pegou a tarefa, escreveu o código (utilitário de CNPJ numérico e **alfanumérico**, IN RFB 2.229/2024), rodou 6 testes, entregou com SHA-256; o revisor automático independente aprovou 7/7 critérios; a decisão ficou para o Renato. |
| 9 | Interface de homologação para o Renato | **Pronta e testada localmente; publicação aguarda a aprovação da imagem.** Mostra decisões abertas, tarefas, andamento, integridade, entregas e a conversa com os agentes; aprova, rejeita, publica, libera e cancela pela rota com login. |

**O que ainda não está no ambiente real:** a aplicação do registro v5 no banco de homologação foi **bloqueada pelo modo automático** desta sessão. O pedido de confirmação de migração do Supabase é cancelado pelo aparelho, como na OD 011, e o caminho alternativo (SQL direto) exige a aprovação do Renato nesta OD. Por isso, o pts-hml v2.4, o cadastro do agente e o painel também ficaram **sem publicar**. Nada foi aplicado pela metade. O ambiente real continua exatamente como a OD 011 deixou. **Produção: inalterada. MCP da Joana: inalterado.**

## 1. Itens 1 a 3 — decisão e publicação só pelo Renato

### Como funciona
1. **Chave de âncora** (pts-hml v2.4):
   - `pak1` = HMAC(`PTS_ANCORA_CHAVE`). O Renato digita o segredo no painel do Supabase, e ele não passa por agente nem pelo banco.
   - Na falta dele, vale `dbk1` = HMAC(senha do banco, que só a função recebe).
   - O id da chave não muda quando a chave de serviço muda (D1-13.1).
2. **Prova de uso único**:
   - O banco guarda só a cabeça de uma cadeia de hashes: x(N), com x0 = HMAC(chave, "PTS-CADEIA/1:época") e x(i+1) = sha256(x(i)).
   - Cada decisão revela o elemento anterior. O gatilho do evento confere sha256(prova) = cabeça e consome a prova (`ancora_usos`, somente acréscimo).
   - Sem a chave ninguém calcula a próxima prova, e uma prova usada não serve de novo.
   - Troca de chave (ex.: `dbk1` → `pak1`) só com autorização da própria cadeia antiga (D1-13.9). Sem a chave da cadeia instalada, **falha fechada** (D1-13.8).
3. **Âncora v2:** HMAC sobre {decisão, tarefa, resultado, por, motivo, em, **prova**}. A conferência do pts-hml refaz tudo com a chave externa.
4. **Gatilho v5:**
   - a decisão tem de estar aberta e ser do tipo certo (aprovar/rejeitar só na `aprovacao`; publicar só na `publicacao`);
   - publicar exige a aprovação já encerrada como aprovada;
   - tudo isso vale para **qualquer caminho de gravação**.
5. **Conferência do banco:** ganhou `decisoes_sem_prova` e `publicada_sem_aprovacao`. A do pts-hml exige os dois zerados, além de cadeia, transições e âncoras.

### Achados do D3 (OD 012) fechados
| Achado | Antes | Agora |
|---|---|---|
| D5-02.6 (ALTO) âncora derivável da chave de serviço | aprovação sem o Renato passava até na conferência | chave independente; `srk1` depois da v5 é acusada; sem prova, 403 |
| D5-02.5 decidir só com a chave de serviço | 201 | **403** (D1-13.3, 4 variantes) |
| D5-02.3 decisão aberta após a forja e publicação forjada | forja chegava a `publicada` | forja recusada na origem; publicação só por decisão própria |
| D5-07.2 IAP espelha forja como humano | espelhava | a forja não entra no registro; `GET /tarefas/{id}` traz `decisoes_conferidas` para a IAP exigir (D2) |

**Limite que fica:**
- Um superusuário que desligue os gatilhos ainda consegue gravar. A conferência acusa essa gravação (D1-13.6), e o pts-hml recusa aprovar e publicar a tarefa.
- Quem pode trocar a senha do banco pelo painel muda a chave `dbk1`. Por isso o segredo dedicado `PTS_ANCORA_CHAVE` é o recomendado (§5).

## 2. Itens 4 a 7

- **Recuperação (D5-04.5):** ao liberar `agente_indisponivel` ou `agente_parado` com a tarefa parada, o registro:
  - escolhe o responsável pelo estado atual (revisor em `executada`/`em_teste`, executor antes disso);
  - cria um item novo com `reentrega_decisao`;
  - fecha o antigo e marca o agente como disponível.

  O motor volta a acionar do zero.
- **Leitura de arquivo (D5-05.1):**
  - formato do D2 (`{ref, sha256, bytes, conteudo_base64}`);
  - limite de tamanho igual ao da gravação;
  - mesmo limite de taxa e registro em `api_log`.

  Com isso, sai o impeditivo nº 1 da revisão inteligente da IAP. Ligar a revisão continua dependendo do D5-05.2 (D2) e da autorização de custo.
- **MCP v3:**
  - `nivel` padrão `leitura` para cadastro novo (quem já existe continua `total`);
  - no código, qualquer valor diferente de `total` vira `leitura`;
  - volta (rollback): (1) aplicar o SQL, que desativa os restritos, registra em `mcp_log` e tira as colunas; o v3 no ar passa a recusar todos (falha fechada); (2) republicar o v2.
- **Independência:** gatilho `tarefa_independente` mais a mesma regra em `criar_tarefa` (resposta 422).

## 3. Item 8 — primeira experiência real de desenvolvimento

- **Agente:** `dev1-claude`, emissor próprio. Token e chave são gerados dentro do banco; na tabela fica só o SHA-256 do token. Modo manual (o agente lê a caixa); projeto `teste`; credencial vale 30 dias.
- **Mão do agente:** `solutions-tests/homologacao/od013/agente-dev1/agente-dev1.mjs`. Ele:
  - lê a caixa;
  - registra `em_execucao` e os modelos (processamento externo, declarado);
  - roda os testes da entrega e sobe a saída como evidência;
  - sobe o código como última evidência;
  - registra custo 0 e `executada`.
- **Revisor:** `revisor-auto` (outro emissor), com critérios objetivos escritos na tarefa:
  - 4 funções exportadas e a regra do valor "ASCII − 48";
  - sem `eval(`;
  - no máximo 80 linhas.
- **Prova local de ponta a ponta** (`od013/e2e-local/e2e-agente.mjs`): tarefa → agente → **6/6 testes** → revisor **aprovou 7/7** → `aguardando_aprovacao`. Em seguida, no painel:
  - mensagem do Renato ao agente e resposta do agente;
  - **Aprovar** e **Publicar** pela tela.

  Resultado: tarefa `publicada`, **íntegra**, cadeia `pak1` época 1 com 2 decisões.
- **Código entregue:** `od013/agente-dev1/entrega-cnpj/cnpj.ts` e `cnpj_test.ts`. Confere o CNPJ da RF (24.916.554/0001-00), o exemplo 11.222.333/0001-81 e o exemplo alfanumérico da Receita (12.ABC.345/01DE-35).
- **No real** (depois da aprovação): `supabase/procedimentos/od013_agente_dev1.sql` cadastra o agente e cria a tarefa `TSK-20261213-DEV101`. O mesmo fluxo roda contra o pts-hml implantado, e a decisão fica para o Renato no painel.

## 4. Testes (execuções finais em `solutions-tests/homologacao/od013/evidencias/execucao-final/`)

| Suíte | Resultado | Leitura |
|---|---|---|
| **D1 OD 013** (novo) | **15/15** | itens 1 a 9, inclusive forja por chave de serviço, por SQL, por prova reaproveitada, troca de chave e CORS |
| D1 OD 011 adaptada ao v5 (03 e 04) | **17/17** | as regras antigas (E-N3, E-N6, E-N10, independência) continuam valendo pelo caminho legítimo (decisão com prova) |
| D1 OD 011 original sobre o v5 | 14/24 | as 10 diferenças são **de propósito**: decidem com âncora sem prova (agora 403); conferência com 2 campos novos; D1-04.4 recusa já na criação; D1-01.2/01.3 comparam com a impressão do banco real, que ainda não tem a v5; D1-02.0 é o SHA antigo da IAP, já conhecido |
| D3 v5 (OD 012) sobre o v5 | 29/44 | **passam agora** D5-04.5, D5-04.6, D5-06.4, D5-06.6. D5-02.2–02.8 e D5-07.2 mudam **de propósito**: montam a forja, que o v5 recusa na origem. D5-05.1 pede arquivo inexistente por emissor de fora (404 correto; ver D1-13.12). Continuam abertos os do D2 (D5-01.4, 03.5, 05.2, 05.4) e os baixos do revisor-auto (05.6, 05.7) |
| D3 v4 (OD 010) | 12/13 | igual à OD 012 (D4-02.3, por desenho) |
| D3 v2 sobre v3 | 19/25 | o mesmo conjunto já conhecido (decidem pelo caminho antigo) |
| D1-05 MCP (Deno) | 2/2 | — |

Ambiente: PostgreSQL 16 local e Deno com o código do ramo od013. Pg_net, Storage e Auth são simulados pelo harness do D3 (OD 012).

## 5. Pendências

**Renato — para a primeira experiência real (uma de cada vez):**
1. **Aprovar a aplicação no banco de homologação** (`solutions-estudio`, só o schema `pts_hml`). São três passos:
   - aplicar `supabase/pts_hml_v5.sql`;
   - publicar o `pts-hml` v2.4;
   - rodar `supabase/procedimentos/od013_agente_dev1.sql`, que cadastra o agente e cria a tarefa.

   Sem isso, o agente e o painel não funcionam no real. A troca é segura: as decisões só ficam possíveis pela rota nova. Nada de produção é tocado.
2. **Aprovar a imagem do painel** (`homologacao.html`). Depois disso, publico em `rf-sistemas.github.io/solutions-estudio/homologacao.html`, com o mesmo login do Estúdio.
3. **Recomendado:** cadastrar o segredo `PTS_ANCORA_CHAVE` no painel do Supabase (40 caracteres ou mais, qualquer sequência). Até lá vale a chave derivada da senha do banco, e a troca para `pak1` é automática e autorizada pela própria cadeia.
4. Decisões abertas de teste antigas: dá para cancelar todas pelo painel quando ele estiver no ar.

**D2:**
- no espelho, exigir `decisoes_conferidas = true` (D5-07.2);
- corrigir D5-05.2 (parecer do modelo) antes de ligar a revisão inteligente;
- adotar R1 no `canonico.ts` (D5-03.5).

**D3:** reauditar o v5/v2.4 e ajustar os testes que montam forja pelo caminho antigo (D5-02.2–02.8, D5-07.2, D5-05.1) para o comportamento novo.

**D1 (próxima):** D5-05.6/05.7 do revisor-auto ("contem" com negação e regex sem limite) e E-N12.

## 6. Onde está cada coisa

| Repositório (ramo od013) | Conteúdo |
|---|---|
| `solutions-estudio` | `supabase/pts_hml_v5.sql`, `ORDEM.txt`; `functions/pts-hml` v2.4; `mcp_estudio_v3*.sql`, `functions/mcp-estudio`; `protocolo/MCP-V3-TROCA-E-VOLTA.md`; `procedimentos/od013_agente_dev1.sql`; `homologacao.html`; este relatório |
| `solutions-tests` | `homologacao/od013/testes-d1-od013`, `testes-d1-od011-adaptados`, `agente-dev1` (cliente, tarefa, código entregue), `e2e-local`, prévias do painel e `evidencias/execucao-final` |
