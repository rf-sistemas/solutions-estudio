# Estudo do fluxo atual de conversa do Estúdio (item 1)

Base lida: tela **SOL v10** (`index.html` em `ec0bc55`, não publicada), funções `estudio-motor`, `estudio-painel`, `pts-hml/pedido_sol.ts` (`ec0bc55`), **MCP** `mcp-estudio-v21` (`51e61a1`), SQL da cadeia `supabase/ORDEM.txt` (`51e61a1`) e o plano do **D8** (`0ccaff0`).
Legenda: **[LIDO]** tirado do código · **[TESTADO]** executado no Postgres 16 descartável desta entrega.

## 1. O que acontece hoje quando alguém escreve na caixa de conversa [LIDO]

`enviar()` (index.html, linhas 636 a 652 da ec0bc55) decide o caminho assim:

| Escolha de IA | Projeto | Para onde vai | Idempotência |
|---|---|---|---|
| IA Própria | projetos da IAP | `enviarIAP()` → IA Própria | não |
| qualquer | `sol` | `enviarSol()` → `POST /pts/v1/painel/pedido-sol` (tarefa PTS) | **sim**: `pedido_id` guardado em `localStorage` antes de enviar |
| **Automático (padrão)**, Motor ou Joana | qualquer outro | `motor({acao:"pedido"})` → **Motor pago** | **não**: sem `pedido_id`; recarregar no meio reenvia |

- A opção **Joana** aparece **desligada** (`ok:false`, "depende da ponte de chat"). Na prática, quem deixa "Automático" manda ao **Motor pago** (a nota da opção diz "hoje o Motor Solutions").
- O único freio do Motor é o `motorAceita` (só recusa o projeto SOL) e o 409 "o Motor ainda está trabalhando no pedido anterior". Um segundo pedido com o Motor na etapa 4 vira "ajuste" do pedido aberto, sem confirmação.
- Anexos sobem antes (`estudio-painel`, `anexo_enviar`) e ficam ligados a pedido do Motor.

## 2. O que a Joana tem hoje pelo MCP (51e61a1) [LIDO + TESTADO]

| Ferramenta | Serve para o canal do Estúdio? | Limitação real |
|---|---|---|
| `demandas`, `demanda_detalhe` | lê a demanda e o histórico | não há "caixa": a Joana precisa listar e comparar; não mostra o Maestro |
| `registrar_demanda` | — | sem protocolo, sem solicitante, **não idempotente** (o ChatGPT repetindo a chamada cria duas) |
| `comentar_demanda` | **responde** ao solicitante | **não idempotente** (resposta repetida aparece duas vezes) |
| `pts_criar_tarefa(demanda=N)` | **encaminha** ao Maestro (o envelope guarda `tarefa.demanda`) | só projetos `teste`, `sol` e `iap`; revisor `desenvolvedor-3` é recusado pelo registro (R-PTS-09), embora o MCP o ofereça |
| `ordem_emitir` | **aciona** o agente | precisa do login PRÓPRIO da Joana, do segredo `JOANA_ORD_CHAVE` e da janela assinada pelo Renato (JANELA/2) |
| `pts_novidades`, `central_atividade` | andamento | por tarefa/ordem; não liga ao pedido de quem pediu |

Conclusão: **o ciclo inteiro já é possível com as ferramentas de hoje**, desde que o pedido do Estúdio vire uma linha de `demandas`. O que faltava era o lado do Estúdio: protocolo, solicitante, idempotência, retorno do Maestro para quem pediu e o bloqueio do Motor.

## 3. Achados laterais [TESTADO]

- `supabase/pts_hml_joana_v2.sql` (OD 015, `dev1-claude` como executor) está no repositório mas **fora do `ORDEM.txt`**. Reconstruído só pelo `ORDEM.txt`, o banco recusa `executor: dev1-claude`, que o MCP 51e61a1 oferece. O banco de teste desta entrega aplica o arquivo depois da cadeia, como no real.
- `schema.sql` cria um bucket (`storage.buckets`); o stub de teste do D1 não traz `storage`. Acrescentei um stub próprio (`testes/apoio/01_stubs_storage.sql`), sem alterar o do D1.
- `demandas.origem` não tem restrição de valores: `estudio` entra sem mudar a tabela.

## 4. Como conectar a Joana (decisão de desenho)

Caminho **A** do plano do D8 (I-3), sem custo novo: o pedido feito na tela vira **demanda com protocolo**; a conversa fica gravada; a Joana lê e responde pelo conector que já existe; o encaminhamento ao Maestro usa `pts_criar_tarefa` com `demanda` e `ordem_emitir`; os retornos (andamento, entrega, impedimento, correção) voltam para a tela de quem pediu. O canal é **assíncrono**: a resposta chega quando a sessão da Joana roda.
