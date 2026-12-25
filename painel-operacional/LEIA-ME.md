# Rota do painel operacional (D1, ORD-20261225-G1LBNYQK e ORD-20261225-95RXBQEK, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado ou ligado. O HML não foi lido. Falta a auditoria do D3 e a aprovação do Renato.

## Limites da Central: `CENTRAL-LIMITES/1` (ORD-20261225-95RXBQEK, sobre `180bdae`)

Fecha a dependência do painel do D6 (`c7aa5bd`, `CONTRATO-LIMITES.md`). Não havia implementação do contrato em nenhum ramo, nem versão mais nova dele.
A rota passa a devolver o campo `limites`, na **mesma** leitura.

- `sql/limites.sql`: `public.painel_operacional(p)` = `joana_operacional(p)` + `limites`. A `joana_operacional`, o MCP e a v31 (`2e536f5`) não mudam.
- `edge/rota-operacional.ts`: projeção fechada do campo. Só os campos do contrato, só inteiro na faixa; o resto sai `null`.
- `sql/limites_volta.sql` e `sql/conferir.sql` (só leitura).

### De onde vem cada valor
| Campo | Fonte lida na hora |
|---|---|
| `prazo_sessao_min` | `central_prazo_sessao_min`; a exceção por agente vem de `_prazo_agente`, só se o `central_ciclo` instalado a usa |
| `retomadas_max` | o limite escrito no `central_ciclo` instalado (`reacionamentos < N`) |
| `validade_min_min` | `central_validade_min_min`, se a cancela (`pts_central`) ainda faz essa conta. No D3, com a guarda ligada, a maior entre ela e `d3_despertar.validade_min` |
| `ciclo.periodo_s` | agenda do `central_ciclo` em `cron.job` |
| `ciclo.acionamento_apos_s` | distância entre as duas agendas + folga |

- Chave ausente: vale o padrão escrito na própria função da Central, lido dela.
- Ilegível, inválido ou agenda fora do comum: `null` só naquele valor. O painel diz "a Central não informou".
- **Único número novo:** a folga de 5 s, em `config.central_limites`. Ela reproduz os 65 s do contrato; eu não a medi. Só esta leitura a usa.

### Provas
| Critério da ordem | Prova (nos dois moldes: `ritmo` = Central atual relatada, `conjunto` = P-1 + ritmo + conjunto `2b9e43f`) |
|---|---|
| Contrato × rota | LC-01: iguais aos números do contrato (D1 20/1/25, D3 45/1/60, ciclo 120/65); NV-03 na tela do D6 |
| Leitura dinâmica | LC-02: prazo, exceção, validade, guarda, agenda, folga e retomadas mudados aparecem na leitura seguinte |
| Ausente ou inválido | LC-03 (12 casos) e LC-04: o painel não anuncia acionamento |
| O informado é o que a Central faz | LC-05: ciclo, cancela e guarda rodando, 1 min antes e 1 min depois de cada limite, D1 e D3 |
| GET sem ciclo, disparo ou escrita | LC-07: dados, agenda e rede iguais; roda em transação somente leitura |
| Reversão | LC-08: depois da volta o banco é igual ao que nunca teve os limites (conferido no `ritmo`); a rota responde 501; reinstala |

Suíte: **9/9** da rota, **9/9** dos limites em cada molde, **3/3** no navegador. Defeitos plantados: **24/24** na rota e **16/16** no SQL.
Testes alterados na suíte da rota: só o nome da função, a versão e o painel do D6 (`857bb3a` → `c7aa5bd`). LM-08 e S20 não foram repetidos.

### L-2 · prazo do impedimento do D3 abaixo de 60 min (diagnóstico; nada foi mudado)
Há duas travas de validade, e só uma registra impedimento:

| Validade que resta na hora do acionamento do D3 | O que acontece (LC-06, medido na bancada) |
|---|---|
| menos de 25 min | a cancela recusa e registra o impedimento **na hora** |
| de 25 a 59 min, na retomada | a guarda do D3 recusa sem registrar. A ordem fica `pendente` e o impedimento só vem **45 min depois**, por `d3_parada_ciclo` (`d3_parada_min`) |
| de 25 a 59 min, ordem nova | a guarda recusa sem registrar. Em 90 min simulados: nenhum impedimento, nenhum alerta |

- **Causa:** `_central_impedir` só é chamado pela cancela. A guarda recusa com exceção, e `acionar()` devolve o motivo sem gravar nada na ordem.
- **Efeito no painel:** o D6 acerta que não haverá novo acionamento. Mas o texto "a Central registrará o impedimento" fica verdadeiro até 45 min depois do previsto, e "esquecida?" pode aparecer antes disso.
- **Decisão do Renato, fora deste ramo:** (a) aceitar e ajustar o texto do painel; (b) a Central registrar o impedimento na hora quando a guarda recusar por validade. A (b) muda o comportamento da Central.

### Limites desta parte
1. O `central_ciclo` do HML não está no repositório. A bancada usa a v5.7 com as duas trocas descritas na leitura de 19/12; `_prazo_agente` bate com o md5 do HML, o `central_ciclo` **não foi reproduzido**. Por isso o `conferir.sql` é obrigatório: `null` ali é parada.
2. O padrão e o número de retomadas são lidos do texto das funções. Se alguém reescrever esses trechos, o valor vira `null`, não um número errado.
3. Só a rota operacional traz `limites`. `GET /pts/v1/painel/central`, também citada no contrato, não foi alterada: não estava na ordem.
4. Testado em PostgreSQL 16; o HML é 17, segundo o D7.

---

# A rota (ORD-20261225-G1LBNYQK)

É a rota que faltava para o painel do D6 (`857bb3a`): `GET /pts/v1/painel/operacional`, na `pts-hml`.
Ela devolve o documento `JOANA-OPERACIONAL/2` da função `public.joana_operacional` (`e8b99c1`), com `limites`.

## O que entra

- `edge/index.ts`: a `pts-hml` v2.13 (`0011b75`) com 3 linhas novas (import, comentário e rota) e a versão `v2.13.2`. Os quatro arquivos vizinhos vêm de `0011b75`, por endereço fixo.
- `edge/rota-operacional.ts`: parâmetros, chamada, projeção e erros.
- `implantacao/pts-hml-entrada.ts`: a entrada para implantar.

O SQL é só o dos limites, acima. MCP, orçamento do D8, coordenação do D4, painel do D6, integração do D7 e credenciais não foram alterados.

## Contrato

| Item | Regra |
|---|---|
| Acesso | O mesmo de `/pts/v1/painel/central`: login de operador ativo, conferido antes de tudo |
| `cursor` | Opcional e opaco. Volta como veio na leitura anterior |
| `tarefas` | Opcional. Até 5 códigos `TSK-…`, separados por vírgula |
| Banco | Uma chamada de leitura, com a `service_role`, só no servidor |
| Saída | Lista fechada de campos e limpeza de texto: as mesmas do MCP v27, importadas por commit |

| Resposta | Quando | O que o painel do D6 faz |
|---|---|---|
| 200 | documento | soma as novidades |
| 400 | cursor, tarefa ou parâmetro fora do contrato | recomeça sem cursor |
| 401, 403 | sem login, login inválido, ou login que não é de operador ativo | para e usa as leituras de hoje |
| 429 | limite por minuto que já existe | tenta na próxima atualização |
| 501 | função ausente ou sem permissão | para e usa as leituras de hoje |
| 503 | banco ocupado ou fora | tenta na próxima atualização |
| 500, 502 | erro inesperado, ou formato desconhecido | tenta na próxima atualização |

Nenhuma mensagem do banco sai na resposta nem no registro de chamadas; lá fica só o código do erro.

## Provas

`testes/rodar.sh` (cerca de 25 s) e `testes/mutacoes.sh`. Precisam de Node 22, PostgreSQL 16, Chromium e deno (`DENO=<caminho>`).

Números da entrega `180bdae`; os atuais estão acima.

- **9/9** com a Edge inteira em Deno e a Central real da bancada (RO-01 a RO-09).
- **2/2** no Chromium: o painel do D6, sem alteração, lendo pela rota (NV-01 e NV-02).
- **20/20** defeitos plantados pegos.
- Testes do próprio D6 em `857bb3a`: **23/23** no núcleo e **7/7** no navegador.

| Critério da ordem | Prova |
|---|---|
| Contrato do D6 funciona | RO-01, RO-04, RO-05, NV-01 |
| Acesso autorizado e negado | RO-01, RO-02 |
| Páginas e dados antigos | RO-04 (155 fases, 60 abertas de até 100 h, resposta perdida), RO-05 (leitura velha, cursor de outro banco) |
| Sem exposição | RO-06, RO-07 |
| Sem escrita e sem consulta redundante | RO-01, RO-08 |
| Sem regressão | RO-09: 30 respostas iguais às da v2.13 |
| Reversão limpa | RO-09: sem as linhas da rota, o arquivo é a v2.13 byte a byte |

Simulados: o login do Supabase, o PostgREST, a tabela `public.operadores`, o disparo das rotinas, o tempo e, no navegador, as demais leituras do Estúdio e o GitHub.

## Instalar (só com autorização)

1. Auditoria do D3 e aprovação do Renato, citando o commit e o `SHA256SUMS`.
2. Conferir que `/pts-hml/saude` responde `pts-hml v2.13`. **Se for outra versão, parar:** esta entrega parte da `0011b75`, que os registros do repositório dão como a que está no ar; não conferi no HML.
3. Instalar antes a função do banco, pelo roteiro de `e8b99c1` (`operacional-joana/LEIA-ME.md`). Depois, `sql/limites.sql` e `sql/conferir.sql`: nenhuma linha com `ok = false`. Sem as duas a rota responde 501 e o resto segue igual.
4. Implantar `implantacao/pts-hml-entrada.ts` com o commit aprovado, mantendo as configurações atuais da função. `/saude` deve responder `v2.13.2`.
5. Conferir: sem login, 401; com o login do operador, 200, `"v":"JOANA-OPERACIONAL/2"` e `limites` com `"v":"CENTRAL-LIMITES/1"`.
6. O D7 liga o atributo `data-operacional` no Estúdio, pelo pacote do D6.

## Voltar

1. Tirar o atributo `data-operacional`, se já estiver ligado. O painel volta às leituras de hoje. Mesmo sem este passo, ele recebe 404 e faz isso sozinho.
2. Reimplantar `supabase/implantacao/pts-hml-v2.13/index.ts`. 
3. Só depois da Edge, `sql/limites_volta.sql`.

## Limites

1. Como toda rota da `pts-hml`, cada chamada conta no limite por minuto e grava uma linha no registro de chamadas. Os dados da Central não mudam (RO-08).
2. Outra versão da `pts-hml` ainda não implantada (por exemplo a v2.14 da F2) precisa receber as mesmas 3 linhas; implantar uma apaga a outra.
3. `desde` e `abertas_apos` existem na função, mas a ordem não os pediu: aqui são recusados com 400. Das ordens abertas, o painel recebe a primeira página (40) e o total.
4. O `deno check` acusa um erro de tipo na função `sha256`, que já existe na v2.13. Não mexi, e não impede a execução.
5. O HML é PostgreSQL 17, segundo o D7; aqui foi o 16. Não testado no Galaxy Tab nem no Dell reais.
