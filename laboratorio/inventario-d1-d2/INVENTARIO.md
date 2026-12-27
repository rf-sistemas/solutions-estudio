# Inventário D1 × D2 e plano de compatibilidade

Etapa 1 de 4 da missão MIS-20261227-79BBB0 · ORD-20261227-2EZAQ30V · TSK-20261227-R5N0Q8 · 27/12/2026.
**Só laboratório: nada instalado, ligado, mesclado ou publicado, e nenhum arquivo existente foi alterado.**

## Conclusão
- **O D2 já escreveu quase tudo o que falta para ele trabalhar como o D1.** O pacote está em `claude/d2-integracao-estudio`, commit `87ce8d03056e78bca54d031ad232b3997d28d28e`. A recomendação é aproveitá-lo, não refazer.
- **Ainda não está pronto para ativar.** Encontrei 4 lacunas que o pacote não cobre (L1 a L4). A L1 derruba o D2 depois de ligado.
- **Uma diferença é de escolha, não de defeito:** missão em etapas continua só do D1.
- **Três decisões** são do Renato ou da coordenação (fim deste documento).

Os códigos E01 a E22 e L1a a L4b são conferidos no git por `conferir.mjs`, cada um no commit exato (lista em `afirmacoes.json`).

## 1. O que o D1 faz e o que o D2 precisa cobrir

"Pacote" é o ramo do D2 acima. "Pronto" quer dizer escrito e testado em laboratório, não instalado.

### Fluxos
| Fluxo do D1 hoje | D2 | Prova |
|---|---|---|
| Receber ordem assinada da Joana | Já permitido na delegação e na janela; bloqueado na política até o Renato liberar | E08, E09, E10 |
| Falar com o registro pela ponte v2, com chaves próprias | Pronto no pacote; falta o Renato gerar as chaves | E01, E02, E03, E04 |
| Selar o pedido com o emissor certo | Pronto. Sem essa correção o registro recusaria o D2, porque nele agente e emissor têm nomes diferentes | E05, E06 |
| Abrir a ordem: `recebida`, `sessao_iniciada`, `execucao` | Mesmo código da ponte | ponte do D2: 30 de 30 |
| Entregar em `entrega/<ordem>` com a linha `ENTREGA:` | Mesma regra | E11, E12 |
| Pedido do titular pela Joana Nativa ("Encaminhe ao D1:") | Pronto: "Encaminhe ao D2:"; nasce desligado | E17 |
| Correção pedida pelo D3 volta a quem fez, e o fim é avisado na conversa | Pronto no pacote | testes D2-01 e D2-16, rodados pelo D2 |
| Missão em etapas | **Não coberto, por escolha do pacote** | E16 |

### Funções do banco e da Joana Nativa
O pacote regrava 14 funções do banco para aceitarem o D2 como executor. Cada uma só é trocada se for idêntica à lida no HML em 27/12.

| Grupo | Funções |
|---|---|
| Pedido do titular | `joana_encaminhar`, `_enc_elegivel`, `_enc_redisparo`, `_enc_conciliar`, `_enc_json`, `_intencao_protegida` |
| Retorno do D3 e correção | `_ret_veto`, `_ret_avaliar`, `_ret_elegivel`, `_ret_fila`, `_ret_vez`, `_ret_ordem_unica` |
| Janela e ordem vencida | `_jd_precisa`, `d1_vencida_ciclo` |

### Permissões
| Permissão | D1 | D2 |
|---|---|---|
| Emissor no registro | `dev1-claude` | `d2-hml`, passa a valer no `ligar.sql` (E18) |
| Repositórios | `solutions-estudio` | `solutions-estudio` e `ia-propria-solutions` |
| Instalar, publicar, mesclar, mexer em segredo | Não | Não, mesma proibição (E13) |
| Ordenar outro agente | Não (só a Joana está na delegação) | Não |
| Auditoria independente | Não; é do D3 | Não; é do D3. A delegação assinada não impede uma ordem `auditar` a D1 ou D2: quem emite é que precisa mandar só ao D3 |
| Aprovar e publicar | Só o Renato | Só o Renato |

### Janelas (telas) e rotas
| Tela | Uso para o D1 | Para o D2 |
|---|---|---|
| `atividade.html` (Central) | Ordens, janela, delegação | Já lista o D2; tem o botão de credencial antigo (**L1**) |
| `assinatura-delegacao/central.html` | Assinar a delegação das janelas | Já inclui D2 a D8 |
| `credencial.html` | Gerar chaves do D1 | Página própria no pacote: `credencial-d2.html` |
| `index.html`, abas Prévia, Código e Arquivos | Mostra as entregas do D1 | Mostra a entrega, mas sem o nome "D2" (**L2**) |
| `index.html`, Acompanhamento D1–D8 | Situação do D1 | Já reconhece `desenvolvedor-2` |
| `homologacao.html` | Tarefas, conversa e decisões | Serve aos dois |

| Rota de `pts-hml` usada pela rotina | D1 | D2 |
|---|---|---|
| `GET /pts/v1/ordens` | sim | igual; cada emissor só recebe as suas |
| `POST /pts/v1/ordens/{código}/fase` | sim | igual |
| `GET /pts/v1/tarefas/{id}` e `POST .../eventos` | sim | igual |
| `GET /pts/v1/caixa` e `POST .../recebido` | sim | igual; hoje a caixa do D2 responde pela IA própria (E18) |
| `POST /pts/v1/arquivos` | sim | igual |

Nenhuma rota nova é necessária para o D2.

## 2. Lacunas que o pacote do D2 não cobre

**L1 · Grave: um botão antigo derruba o D2 depois de ligado.**
- A tela da Central tem "Entregar credencial (assinar)", feita para o arranjo anterior do D2 (L1a), com o mesmo emissor `d2-hml` (L1d).
- Assinar ali desativa todas as chaves do emissor (L1b), cria outra e troca o token (L1c). A ponte sela sempre com a `k1` (E07) e guarda o token antigo: o D2 passaria a ser recusado.
- O `ATIVAR.md` não avisa (L1e).
- *Correção sugerida:* retirar o botão antes do passo 8 do `ATIVAR.md`, ou recusar a troca quando o emissor estiver ativo. Até lá, não usar o botão.
- *Limite:* lido no código versionado; não testei no HML.

**L2 · Leve: a tela de entregas não reconhece o D2.** Ela procura `dev2-claude` (L2a), e o id real é `desenvolvedor-2` (L2b). A entrega aparece, mas com o id no lugar de "D2". *Correção:* uma linha em `paineis/estudio-entregas.js`.

**L3 · Média: a rotina do D2 deixou de proteger o ramo `od015`.** O texto do D1 proíbe gravar em `od015` (L3a); o do D2 diz `od016` (L3b), ramo que não existe no GitHub. *Correção:* citar `od015` em `d2-rotina.md`.

**L4 · Média: a proteção de arquivos tem dois buracos.**
- Só o D2 a executa; o D1 não (E14, E15). Se o D1 começar depois, ninguém percebe até o D2 conferir de novo.
- A lista de reservados não inclui `custodia/ordens-core.mjs`, que confere todas as ordens (L4a), nem o workflow da ponte (L4b).
- *Correção:* reservar esses dois arquivos e levar a mesma regra à rotina do D1.

## 3. Conflitos evitados

| Conflito possível | O que evita | Situação |
|---|---|---|
| D1 e D2 na mesma tarefa | Trava do D6 (E19) | O D2 a leu no HML em 27/12 (E20); eu não conferi o HML |
| Mesmo trabalho em duas tarefas diferentes | Nada: a trava olha só o código da tarefa | **Aberto**; cabe à Joana não duplicar |
| Mesmo arquivo em dois ramos | Guarda `paralelo.mjs` do D2 | Rodei em 27/12: nenhum conflito novo; 9 ramos antigos cruzam na ponte e já conflitam com o `main` |
| Mesma função do banco em arquivos diferentes | A guarda não vê; o SQL do D2 para se a função mudou | `conferir.mjs` passa a listar: 1 das 14 (`joana_encaminhar`) é regravada em 3 ramos antigos da Joana Nativa |
| Um agente gravar pelo outro | Emissor, token e chaves separados | Pronto no pacote |
| D2 e IA própria respondendo pela mesma caixa | A caixa muda de dono ao ligar (E18) | Pronto; a escolha do emissor segue pendente no Registro (E22) |
| Pacotes do D2 e do D8 juntos | Quem chega depois para sozinho (E21) | Precisa de decisão |
| Dois agentes gravando no ramo da ponte | Um arquivo por pedido, nunca `--force` | Em uso |
| Pedido ao D2 cair no D1 | Só comando explícito; o banco decide pelo texto gravado | Pronto no pacote |

## 4. Plano de compatibilidade
1. **D2 corrige L1 a L4** sobre o próprio pacote. L2 e a regra do D1 em L4 mexem em arquivos comuns: um só dono por vez.
2. **D3 audita** o pacote corrigido.
3. **Renato decide** os três pontos abaixo e autoriza a mescla e a instalação, desligada.
4. **Ativação** pela ordem do `ATIVAR.md` do D2: v24 da Joana Nativa no ar, instalar desligado, gerar chaves, criar a rotina, ligar, assinar a delegação e fazer a prova real no projeto teste.

Parar na hora: `integracao-d2/sql/desligar.sql`. O D1 não depende de nada disso.

### Decisões
1. **Emissor do D2:** `d2-hml` (recomendado, é o que o pacote usa e separa o D2 da IA própria) ou `ia-propria`.
2. **Pacote do D2 ou do D8:** recomendo o do D2 para esta missão. Não li o do D8, que está em outro repositório.
3. **Missão em etapas:** manter só com o D1 (recomendado para a ativação) ou estender ao D2 depois. Sem isso, a equivalência não é total.

## 5. Conferência do D3
| # | Conferir | Como |
|---|---|---|
| 1 | Afirmações deste inventário | `node laboratorio/inventario-d1-d2/conferir.mjs`: 33 conferem, 0 falham |
| 2 | O conferidor acusa erro | `node --test laboratorio/inventario-d1-d2/testes/conferir.test.mjs`: 6 de 6 |
| 3 | Só esta pasta mudou | `git diff --name-only origin/main...<commit>` |
| 4 | L1, a mais grave | L1a a L1e e E07; se possível, repetir numa cópia do banco |
| 5 | Testes do pacote do D2 | `evidencias/testes-do-pacote-d2.txt` |
| 6 | O que não consegui repetir | lista abaixo, com acesso ao `solutions-tests` |

Antes do item 1, num clone raso: `git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'`.

## 6. O que não foi verificado
- **HML:** não li o banco nem as funções no ar. O que digo dele vem do pacote do D2 ou de código versionado.
- **Ciclo completo do D2 (21 testes), regressão do D1, isolamento do D4 e trava do D6:** dependem do `solutions-tests`, fora do ambiente desta rotina. Os resultados positivos são dos autores, não meus.
- **Funções alteradas por troca de texto dentro do SQL** não aparecem na lista de disputas do `conferir.mjs`.
- **Rotas:** lidas em `ec0bc55` (`pts-hml` v2.14), a versão mais nova que achei no repositório; a do ar pode ser outra.
