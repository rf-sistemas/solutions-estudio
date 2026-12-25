# estado_operacional da Joana, versão corrigida (D1, ORD-20261225-J56Z8VQY, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.
Corrige só o delta da v27 (`d4497e6`). P-1, ritmo e S20 não foram tocados. Falta a auditoria do D3 e a aprovação do Renato.

Os pareceres completos (D3 `e062cb6`, D5 `f50e856`, D8) estão em repositório fora do alcance desta sessão. Usei os fatos das notas 20, 21 e 24.

## O que mudou

| Achado | Correção | Prova |
|---|---|---|
| **A-1** (D3): texto cru em detalhe de fase, alerta e bloqueio | Todo texto livre passa por limpeza **no banco** e de novo na Edge, com o `limparTexto` do D3. O detalhe de alerta saiu; ficam tipo, agente, hora e ordem. Também limpos: notas, decisões, motivo da política, autor, projeto, finalidade e ramo da entrega | OP-09, OP-10, LT-01, ED-01 |
| **I-1** (D5/D8): 155 fases viravam 80 e o cursor avançava | Páginas da mais antiga para a mais nova. O cursor só anda sobre o que saiu; `ha_mais` manda continuar | OP-11 |
| **I-2** (D5): gravação confirmada tarde sumia | O cursor segue a **transação** que gravou a linha, não o relógio. Não há margem de tempo: transação longa aparece quando confirma | OP-12, OP-13 |
| **I-3/I-5**: reinício, 48 h e cursor futuro calados | Cada caso vira um aviso em `continuidade.avisos`, e a leitura recomeça sem pular | OP-14 |
| **I-4/B-6**: abertas antigas não apareciam | Total, vencidas e impedidas, sem limite de idade, em páginas | OP-15 |
| **B-5**: "pode emitir" parecia garantia | Diz o que não verificou. Por tarefa pedida: se está no escopo da janela e quais finalidades estão ocupadas. Quem decide é a Central | OP-16 |
| **B-4** (D3): lote contava como uma chamada | Cada chamada do lote pesa, tudo ou nada, antes de executar | MC-02 |
| **D8**: 429 sem hora | Diz a hora em que o pedido inteiro cabe e que nada foi executado; traz `Retry-After` | MC-06, ED-01 |

**O preço do cursor novo:** enquanto houver gravação aberta no banco, a leitura seguinte pode repetir linhas. A Joana descarta pelo `id`. Resposta perdida: repetir o cursor antigo.

## Orçamento por hora: proposta, desligada

Sem configurar nada, os limites são os de antes: **60/h para tudo e 120/h só da leitura consolidada**.
A proposta do D8 está pronta atrás de `MCP_ORCAMENTO`: balde próprio para as escritas, parte delas reservada às ordens, conexão fora do orçamento, e nota repetida não grava duas vezes. Configuração incompleta ou inválida volta aos limites de sempre.

Recusa na primeira tentativa, em simulação (`evidencias/simulacao.txt`; taxas aproximadas das notas do D8, não é medição):

| 8 agentes, no pico | Ordens | Outras escritas | Conexão |
|---|---|---|---|
| v26, no ar | 70% | 68% | 66% |
| v27 sem configurar | 51% | 51% | 48% |
| Exemplo A: escritas 60, reserva 20 | 6% | 28% | 0% |
| Exemplo B: escritas 90, reserva 30 | 0% | 4% | 0% |

**Decisão do Renato:** se liga e com quais números. Os exemplos usam geral 60 e consolidada 120. No pico simulado, o A ainda recusa ordens.

### Conexão fora do orçamento (D8, 25/12/2026)

O ChatGPT faz três pedidos de conexão para cada ferramenta. Contados por hora, eles recusavam ordens com vagas livres. Agora abrir conexão não gasta nem espera leitura, escrita ou ordem.

- **Autenticação:** igual. Token, login e `mcp_acessos` são conferidos no índice, antes do orçamento.
- **Abuso:** `conexao_por_minuto` conta, por login, toda mensagem que não é ferramenta, inclusive em lote misto e corpo ilegível. Passou, 429 com espera de até 1 minuto. Recusada não grava. Uma ordem enviada direto não depende dela.
- **Ferramentas da v28:** `estudio_recebimento` e `estudio_tratar` entram nas escritas comuns; `estudio_recebimento_situacao` e `estudio_tempos` são leituras.
- **Configuração de referência, não ativada:** `{"geral":60,"consolidada":120,"conexao_por_minuto":300,"escritas":90,"reserva_ordens":30,"reenvio_min":10}`. O campo antigo `conexao` é recusado de propósito e volta aos limites de sempre. O piso de `conexao_por_minuto` é 120.

Limites: (1) sem `MCP_ORCAMENTO`, a conexão continua parando com o geral cheio, como hoje. (2) A trava é exata dentro de uma instância da Edge; entre instâncias, pedidos simultâneos podem passar um pouco. (3) Quem tiver o token da Joana pode ocupar a trava do login dela; o remédio é desativar o login. (4) Já era assim: ferramenta inexistente ou com parâmetros inválidos responde erro sem gravar em `mcp_log`, então não gasta limite nenhum.

## Testes

Node 22, PostgreSQL 16 e deno. `testes/rodar.sh` leva cerca de 20 s, `testes/mutacoes.sh` cerca de 25 s.

- **38/38** casos, e **9/9** repetidos sobre o conjunto P-1 + ritmo (`2b9e43f`).
- **37/37** defeitos plantados pegos.
- A Edge v27 inteira rodou aqui pela primeira vez, em Deno, contra um Supabase falso (ED-01 e ED-02). A v28 inteira roda em CX-01 a CX-07, com a sequência de pedidos do ChatGPT.
- Reais: `central.ts`, travas do D4, S20, guardas. Simulados: o disparo das rotinas, o Supabase da Edge e o tempo.

## O que cada um verifica (só o que mudou desde `d4497e6`)

- **D3:** `sql/joana_operacional.sql` (`_joana_limpar`, `_joana_nome` e onde são usados), `projetar()` em `mcp/operacional.ts`, permissões das 4 funções. OP-05, OP-09, LT-01; M01, M02, M06 a M11, M22, M23.
- **D5:** o trecho "novidades" e a montagem do cursor no mesmo SQL. OP-11 a OP-15; M12 a M20. Vale repetir a carga dele de 155 fases e as transações longas.
- **D8:** `mcp/limite.ts` e `testes/simular.mjs`. MC-01, MC-02, MC-06 a MC-12, CX-01 a CX-07; M24 a M29 e M31 a M37. Vale trocar as taxas pelas medidas dele.

## Aplicar (só com autorização) e voltar

1. Auditoria do D3 e aprovação assinada do Renato, citando o SHA256 do SQL (`SHA256SUMS`) e o commit.
2. `sql/conferir.sql` com os itens 1 a 6 em `true`; depois `sql/joana_operacional.sql`; repetir o `conferir.sql`, com o item 9 em `true`.
3. Implantar `implantacao/mcp-estudio-entrada.ts` com o commit. Não criar `MCP_ORCAMENTO`.
4. Atualizar a lista de ferramentas do plugin da Joana.

É independente do conjunto P-1 + ritmo: pode entrar antes ou depois.

**Volta:** reimplantar a entrada da v26 e rodar `sql/joana_operacional_volta.sql`. O banco fica idêntico (OP-08). Se a proposta tiver sido ligada, a v26 conta as conexões registradas no limite dela por até 1 hora.

## Limites

1. O cursor depende de fases e eventos só receberem linhas novas. O `conferir.sql` confere os gatilhos que garantem isso.
2. Depois de uma restauração do banco, um cursor antigo pode não ser reconhecido como futuro. Nesse caso, recomeçar com `desde`, no máximo 48 h; o que for mais antigo se confere com `pts_tarefa`.
3. A limpeza reconhece formatos, não adivinha: um segredo escrito como palavra comum passa. Ela também tira trechos legítimos com 24 caracteres ou mais, como SHA dentro de nota.
4. **Achado fora deste delta:** o `limparTexto` do D3, usado nas outras ferramentas, não reconhece identificador de rotina `trig_…` (só `rtn_` e `trg_`) nem palavra partida por caractere invisível. Aqui o banco já tira o `trig_`; a palavra partida continua passando. Não mexi no módulo dele.
5. Pedidos simultâneos podem passar um pouco do limite por hora: a conta é feita antes de executar. Já era assim.
6. A nota repetida só é reconhecida se a primeira já tiver terminado. Ordem repetida continua barrada pelo S20, com qualquer configuração (OP-16).
7. O HML é PostgreSQL 17 segundo o D7; aqui foi o 16.
