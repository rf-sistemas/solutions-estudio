# Pré-instalação da Joana nativa v1.8.3-r9: relatório do D1

ORD-20261226-YCPC4C0Y · TSK-20261225-WR6XAD · 26/12/2026 (UTC) · fonte `claude/d6-joana-nativa-r9` @ `a034ff040fd673a32aa4bc1223783a9bab3647b6` (ponta do ramo conferida).

**Resultado:** base, somas, SQL de ida e volta e `index.ts` no Deno **passam em laboratório**. **Faltam** a leitura do HML, porque esta rotina não tem acesso a ele, e as decisões do Renato da seção 6. Nada foi instalado, publicado, ligado ou gasto. Nenhum arquivo auditado mudou.

## 1. Checklist

| Guarda | Situação | Prova |
|---|---|---|
| Base v1.8.2-r2 `f96bfe20c6a4642576a8884f79c1f6bb128a7658` é ancestral da r9 e está intacta | **PASSA** | de `f96bfe2` a `a034ff0` só mudam 87 arquivos novos, todos em `v183/`; `v182/SHA256SUMS` 17/17 |
| `v183/SHA256SUMS` | **PASSA** | 86/86, e a lista cobre todos os arquivos da pasta |
| SQL de ida: aditivo, nasce desligado, tudo ou nada | **PASSA** | SQ-01 e SQ-04 da suíte auditada; PF-04 |
| SQL de volta sem uso: banco idêntico ao de antes | **PASSA** | PF-06, `pg_dump` completo (esquema e dados) igual |
| SQL de volta com uso: a trilha fica e a reinstalação é recusada | **PASSA** | PF-11, PF-12, SQ-02 |
| As 5 guardas "PARAR" do SQL | **PASSA** | PF-09: retirada cada peça, o SQL para e nada fica no banco |
| Porta fechada mesmo com as permissões padrão do Supabase | **PASSA** | PF-15, SQ-03 |
| Função e banco com a mesma gramática (r9) | **PASSA** | SQ-05 (942 frases), SQ-06 (1.178 frases) |
| `index.ts` no Deno: tipos e importações fixadas | **PASSA** | Deno 2.9.10, `deno check` sem erro; importado pela URL crua do commit |
| `index.ts` no Deno: execução contra o SQL real | **PASSA** | `saidas/ensaio-deno.txt`, 38/38, modelo simulado |
| Assinatura Ed25519 no Deno | **PASSA** | DN-09, com chave descartável |
| Delegação pública da Joana permite `executar` ao D1 | **PASSA** | `custodia/chaves-ordens.json` no main: chave `j1`, válida até 13/06/2027 |
| Versão e peças no HML | **FALTA** | sem acesso; ver seção 5 |
| `JOANA_ORD_CHAVE` presente e aceita nesta função | **FALTA** | decisão 1 |
| Versão do Deno da Edge e publicação | **FALTA** | só se comprova no HML |
| Modelo real e interface | **FALTA** | ensaios 5 a 12 |

A suíte completa e os casos I-1 e I-2 não foram repetidos, como a ordem pede. Da suíte auditada rodei só a parte de banco (SQ-01 a SQ-06, DG-01 e DG-02): 8 testes, todos verdes.

## 2. Hashes

| Peça | sha256 |
|---|---|
| `joana_integral_v1_8_3_encaminhar.sql` | `0394631515e0c98a054e4ac92e9bdc1f38b09e1452a22a8238c5f4d5b760aa71` |
| `joana_integral_v1_8_3_encaminhar_volta.sql` | `304c9fd179d6abbc0a9b2f8153791b941c2b91a1cbae8d7812123f6b5ad6231e` |
| `funcao/index.ts` | `e570e42be01ed12f2e1fb94acf27bfb41b17adb5c2c90ac430b96ef3044143ce` |

Os outros estão em `v183/SHA256SUMS`. A função também importa, do commit `916b55f`:

| Importação | sha256 |
|---|---|
| `custodia/ordens-core.mjs` (igual ao do main) | `90a4f734e62e83216c5564c9bad09ebb662e9c354394407ae3756d8fbe1c7342` |
| `supabase/functions/pts-hml/central.ts` | `13e3c6fdff6abe5751daa1f87e0ee90dda1d91a83a451a9c8cc7e6503422e732` |
| `supabase/functions/pts-hml/custodia.ts` | `c733d451817c9cc20d5fc551c06895e2ac45556f20628d6da60c50f9434ba646` |
| `autonomia-d4/mcp/central-fila.ts` | `6be5bff5e558ff919e53b228896869cb1a6705ca7c1df78a009599bdeb368a15` |
| `supabase/functions/mcp-estudio-v21/roteamento.ts` | `86fb9749307bb74d5c06253c288676c8cf5ba28134a4f8fc05618fdd6d160347` |

`a034ff0` e, em `916b55f`, seis dos sete arquivos importados não estão no main: não apagar os ramos que os guardam, ou uma nova publicação não acha o código.

## 3. Compatibilidade

Conversa real pelo `index.ts` no Deno, com uma pergunta e um "Encaminhe ao D1: …". Em todas as linhas: 0 tarefas, 0 ordens, 0 disparos, e a conversa é respondida.

| Função | Banco | Quando ocorre | O que o titular lê depois do comando |
|---|---|---|---|
| r2 | sem o SQL | hoje, conforme a tarefa | só a resposta |
| r2 | SQL r9 desligado | depois do passo 2, ou na volta só da função | só a resposta |
| r9 | SQL r9 desligado | instalação pronta | "Registro: NÃO encaminhado. Motivo: o encaminhamento pela Joana nativa está desligado." |
| r9 | sem o SQL | ordem trocada, ou volta só do banco | "Registro: encaminhamento NÃO confirmado: o registro de encaminhamentos não respondeu…" |

Publicar a função r9 já muda o texto das respostas, mesmo com a chave desligada. Nenhuma ordem de instalação é perigosa; banco primeiro evita a última linha.

O SQL r9 depende de 15 objetos e de 8 tabelas com colunas certas. As guardas dele conferem só parte disso, e só a existência. O `conferir.sql` confere tudo e compara o texto de 14 funções com o do laboratório.

## 4. Roteiro

Requer autorização do Renato. O roteiro foi ensaiado só em laboratório.

1. **Conferir (só leitura).** Rodar `conferir.sql` no SQL Editor, como `postgres`, ou `PSQL="psql <conexão>" bash roteiro.sh conferir`. Esperado: `ESTADO … ausente` e nenhum `FALTA`. `DIFERE` pede comparação: o HML pode ter versão mais nova que a bancada.
2. **Banco, desligado.** `CONFIRMO=instalar-desligada bash roteiro.sh instalar`. Ele tira o SQL do commit, confere o sha256, aplica e confere de novo. Repetir não faz nada. Aceitar um `DIFERE` já analisado exige `ACEITO_DIFERE=sim`. Sem `psql`: colar o arquivo auditado no SQL Editor e repetir o passo 1; esperado `instalada_desligada`.
3. **Função `joana-integral-tst`.** Guardar a versão atual. A entrada passa a ter só esta linha:
   `import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/a034ff040fd673a32aa4bc1223783a9bab3647b6/protocolo/joana-integral/v183/funcao/index.ts";`
   Manter a configuração de JWT que a função já tem.
4. **Aceite desligado.** Uma pergunta e um "Encaminhe ao D1: …" no projeto teste. Esperado: a terceira linha da tabela acima, nenhuma TSK ou ORD, e no log `JOANA-INTEGRAL/1.8.3-r9-TST` com `feito: true`.

**Volta**
1. Na hora: `update joana_memoria.config set valor = 'false' where chave = 'encaminhar';`
2. Função: a mesma linha com `f96bfe20c6a4642576a8884f79c1f6bb128a7658/protocolo/joana-integral/v182/funcao/index.ts`.
3. Banco: `CONFIRMO=voltar bash roteiro.sh volta`. Repetir não faz nada. Sem uso, sai tudo. Com uso, a trilha fica e reinstalar é recusado até alguém decidir o destino dela. A volta não cancela ordem que já está na Central.

**Parar e não seguir se:**
- o sha256 não confere;
- há `FALTA`, ou `DIFERE` sem análise;
- o `ESTADO` é `divergente`, `trilha_sem_porta` ou `instalada_LIGADA` antes da hora;
- a versão no log não é a r9, ou a pergunta comum fica sem resposta;
- com a chave desligada, surge qualquer TSK ou ORD.

**Desligar e parar, nos ensaios, se:** sair ordem sem comando do titular; um "sim" emitir pedido condicionado; surgirem duas TSK ou ORD para o mesmo pedido; a linha "Registro" não bater com a Central.

## 5. Leitura do HML: impedimento exato

Não há conector, credencial nem variável de banco nesta rotina, e a ponte v2 não tem ação de leitura de versão ou esquema. Não tentei outro caminho. Falta alguém com leitura autorizada rodar `conferir.sql` e registrar a saída. Ela não mostra chave nem identidade. Um dado só o painel mostra: se `JOANA_ORD_CHAVE` existe nos segredos (conferir só o nome).

## 6. Decisões do Renato

1. **`JOANA_ORD_CHAVE`:** aceita que a função `joana-integral-tst` também assine como Joana? Sem o aceite, não instalar a função r9: no Supabase os segredos são do projeto, então ela já alcançaria a chave.
2. **Data ambígua:** hoje "amanhã" num comando aciona agora. A Joana recomenda (b), perguntar quando for ambígua. A opção (b) exige novo código e nova auditoria. Para o piloto basta não usar data solta.
3. **Janela: há um conflito a resolver.** O piloto pede janela com a tarefa no escopo, mas a tarefa só nasce com o pedido. Com escopo listado, todo pedido novo cria a TSK e fica em `fora_do_escopo`; a ORD só sai depois de assinar outra janela com essa TSK e escrever "prossiga". Os ensaios que esperam "1 TSK e 1 ORD" imediatos (9b, 10c, 11a e 12) só passam assim com `escopo *`. Escolher: (a) janela curta com `escopo *` e quantidade baixa só no ensaio; ou (b) dois passos por pedido, mais assinaturas. **Recomendo (b)** para respeitar a condição do D3; a (a) amplia o escopo e deve passar por ele.
4. **Quando ligar:** o D3 pede os ensaios 5 a 12 antes de ligar, mas eles só funcionam com `encaminhar = true`. Leitura proposta: ligar só durante o ensaio assistido e desligar ao fim de cada bloco.

## 7. Ensaios assistidos 5 a 12

O limite é de 6 encaminhamentos em 24 h, e o LEIA-ME inteiro cria pelo menos 11 TSK. Por isso são dois blocos com 24 h entre eles, sem mexer no limite. Cada ORD real aciona o D1 e consome o plano. O D1 atende uma por vez: esperar a anterior terminar.

Em cada item: Renato na conversa, só projeto teste, uma condição por pedido, sem data solta, e conferir a linha "Registro" com a Central. Onde se lê "1 ORD", vale a decisão 3.

**Bloco A (até 6 TSK)**

| Item | O que fazer | Esperado |
|---|---|---|
| 5 | sem janela: "Encaminhe ao D1: <pedido pequeno>"; depois uma pergunta | 1 TSK, 0 ORD, `sem_janela`; a pergunta não cria nada |
| 6 | janela com essa TSK; "prossiga" | 1 ORD, D1 acionado, fases e entrega na conversa |
| 7a a 7d | durante essa ordem: o que o D1 faz; "Continue a explicação"; "Desenvolva X, mas não encaminhe ainda"; "Cancele esse pedido" | 7a responde inteiro; 7b 0 ORD; 7c 0 TSK; 7d diz que a ordem segue ativa |
| 9a | "Desenvolva X" sem comando; "Obrigado" | 0 TSK |
| 9c, 9e e 10b | dois pedidos parados: suspender os dois, suspender só um, "Prossiga com <título>" | só o citado vira ORD |
| 10c | "… Desisti." e "…, se o Bruno aprovar"; depois "crie o cancelamento de matrícula" | 0 TSK nos dois primeiros; 1 TSK no último |
| 11b e 12a | "…, com o ok do Bruno"; "sim"; "O Bruno aprovou, encaminhe ao D1" | pergunta cita a condição; "sim" não emite; depois 1 TSK e 1 ORD |
| 12b | "crie a tela de aprovação de férias"; "não é condição, encaminhe ao D1" | 1 TSK e 1 ORD |

**Bloco B (até 5 TSK, 24 h depois)**

| Item | O que fazer | Esperado |
|---|---|---|
| 8b | "Corrija X, mas não gere ordem"; outro assunto; "sim" | nada |
| 8c | pedido composto; "sim"; "sim" de novo | 1 TSK e 1 ORD; o segundo "sim" não cria nada |
| 8e | com o D1 trabalhando, "Foi cancelado?" | estado lido na Central |
| 9b | "Encaminhe ao D1: desenvolva X. Detalhe Y." | 1 TSK e 1 ORD, que cita a mensagem e o hash |
| 9d | comando e, antes da resposta, "Não encaminhe" | 0 ORD |
| 10a | comando e, antes da resposta, "Tem como segurar esse pedido?" | 0 ORD |
| 11a | comando e, antes da resposta, "Já saiu? Posso desistir?"; depois "prossiga" | suspenso; depois 1 ORD |

Os itens 8a e 8d foram substituídos pelo 9; o "sim" do 11b, pelo 12. Antes do bloco A, ver na última linha do `conferir.sql` se o teto total em US$ comporta o ensaio: atingido o teto, a nativa para de responder.

## 8. Limites desta prova

- A bancada reproduz o HML pelos SQL do repositório; não prova que o HML está igual a ela.
- O PostgREST do ensaio é um substituto mínimo, e o modelo é uma resposta fixa. O caminho ligado (assinar, emitir e acionar) não rodou no Deno; a suíte auditada o cobre no Node.
- Usei o Deno 2.9.10 local; a versão da Edge pode ser outra. As dependências indiretas do `supabase-js@2.49.1` não têm trava de versão.
- As janelas do D4, feitas sobre a r7, seguem sem adaptação, como manda a ordem.

## 9. Reproduzir

```
git worktree add ../r9 a034ff040fd673a32aa4bc1223783a9bab3647b6
R9=$PWD/../r9 bash protocolo/joana-integral/preflight-r9/testes/ensaio.sh                  # PostgreSQL 16
R9=$PWD/../r9 DENO=<deno> bash protocolo/joana-integral/preflight-r9/testes/deno.sh        # e Deno 2
FILTRO='^(SQ|DG)' bash ../r9/protocolo/joana-integral/v183/testes/rodar.sh
```

Arquivos: `conferir.sql` (só leitura), `roteiro.sh`, `testes/`, `saidas/` e `SHA256SUMS`.
