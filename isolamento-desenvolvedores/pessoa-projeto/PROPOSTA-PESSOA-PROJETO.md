# Isolamento por pessoa e por projeto — PESSOA-PROJETO/1 (DEV102, entrega 5, itens 5 e 6, D7)

**Situação: PROPOSTA com laboratório.** O SQL não foi aplicado no HML, em produção nem em nenhum projeto Supabase. Ele roda só num PostgreSQL 16 descartável, criado e apagado pelo próprio laboratório. Não foi criada conta, credencial nem permissão, e não houve despesa. Este trabalho fica separado da integração visual do D6 (`claude/d6-aprovacao-visual`) e da tela do D8: aqui há só banco, regras e provas.

## Alinhamento com a Demanda 20 (D8 @0ccaff0)
| Demanda 20 (PLANO-ESTUDIO-INTEGRAL.md) | Aqui |
|---|---|
| §5 "Login individual: a tabela `operadores` vira `pessoas`" | `estudio.pessoas` (dono, funcionario, agente), com `auth_uid` único e `ativo` |
| D-1 "Membros por projeto e papéis (dono, coordenação, desenvolvimento, teste, leitura), com RLS no banco" | `estudio.projeto_membros(pessoa, projeto, papel)`, com prazo opcional (`expira_em`), e RLS em todas as tabelas |
| §5 "O papel decide as ações (matriz `PODE` em `fluxo-core.js`)" | `estudio.papeis_acoes`, a mesma matriz, mais `gerir_membros` (só o dono) |
| §5 "Anexos e prévias com prefixo `projeto/<id>/`" | `estudio.arquivos` com a trava `arquivos_prefixo` (a mesma regra serve à política do storage) |
| §5 "`mensagens` ganha `pessoa`; nada cruza projeto" | `estudio.mensagens(projeto, pessoa, compartilhada)`: rascunho privado da pessoa, resumo compartilhado com o projeto |
| §5 "Código em repositório próprio de cada projeto" | `projetos.repositorio` único, e o laboratório git com um repositório por projeto |
| Histórico e responsabilidades com cadeia de eventos | `estudio.auditoria`, que só cresce e é encadeada por sha256, com `conferir_auditoria()` |
| Tabela de responsáveis: "SQL de pessoas, membros e RLS, com testes PG16 e mutações — D7" | Este pacote |

## Matriz pessoa × projeto do laboratório (dados fictícios)
| Pessoa | agenda | estoque | Observação |
|---|---|---|---|
| Ana (funcionária) | desenvolvimento | — | |
| Bruno (funcionário) | — | desenvolvimento | |
| Eva (funcionária) | leitura | — | vê só o que é compartilhado |
| Carla (ex-funcionária) | desenvolvimento | — | `ativo = false`: não vê nada |
| Diego (temporário) | teste, vencido | — | `expira_em` no passado: não vê nada |
| agente-lab-1 (agente) | desenvolvimento | — | agente também é pessoa, com participação própria |
| dono-lab | dono | dono | único que aprova, e nunca a própria demanda |

## Como a identidade chega ao banco
`estudio.atual()` lê `request.jwt.claims`, o mesmo que o Supabase entrega ao banco a cada pedido. Só identifica alguém quando o token traz `role = authenticated`, um `exp` ainda no futuro e o `sub` de uma pessoa **ativa**. Todas as políticas passam por `estudio.pode(projeto, ação)`. Essa função confere a participação, o papel, o projeto ativo e o prazo. As funções são `security definer` com `search_path` vazio, e o `anon` não tem acesso nenhum.

## Requisitos mínimos do parecer D5 (§8) cobertos aqui
| Req. | O que pede | Aqui | Prova |
|---|---|---|---|
| 1 | Identidade individual | `pessoas` + `atual()` (token por pessoa, ativo, não vencido) | P19, P20, P21, P30; M03, M04, M19 |
| 2 | Projeto como fronteira no servidor | RLS com `pode()` em todo dado de projeto | P02, P03, P04, P09, P12, P23; M01, M02 |
| 3 | Papéis por projeto, quem dá papéis com trilha, sem autoria = aprovação | `papeis_acoes`, `conceder()` (só dono, nunca a si mesmo, auditado), aprovação sem autoaprovação | P11, P14, P15, P16, P18, P27; M10, M11, M14, M18 |
| 4 | Aprovação presa ao conteúdo | `aprovacoes.commit_sha` (40 hex) por demanda; a passkey continua no fluxo do REGISTRO-AUT/1 | P17, P18 |
| 6 | RLS em todas as tabelas; ensaio "A tenta ler B" | `force row level security` nas 9 tabelas | P01 a P31 |
| 7 | Arquivos por projeto | prefixo `projeto/<id>/`, sem `..` | P12, P13; M09 |
| 8 | Trilha imutável e encadeada | `auditoria` só cresce, com sha256 encadeado | P24, P28, P29; M12, M17 |
| 12 | Entrada e saída de pessoas | `ativo`, `expira_em` | P21, P22 |
| 13 | Ensaio com 2 funcionários e 2 projetos (leitura cruzada, escrita cruzada, autoaprovação, token vencido), com PASS/FAIL guardado | os dois laboratórios abaixo | `evidencias/laboratorio-pg.txt`, `evidencias/laboratorio-projetos.txt` |

Os requisitos 5 (credenciais só no servidor), 9 (sessões), 10 (custos por pessoa) e 11 (rulesets e App por agente) dependem de decisões e de configuração fora do banco. Estão na proposta de identidade, no pacote privado.

## Laboratório 1: PostgreSQL 16 (banco)
`node isolamento-desenvolvedores/pessoa-projeto/laboratorio-pg.mjs` sobe um cluster descartável (só por socket local), aplica `esquema.sql` e `semente-lab.sql` e roda **31 cenários**, cada um numa transação desfeita no fim. Depois aplica **19 mutações**, cada uma um defeito plausível numa cópia do banco, e exige que algum cenário acuse cada uma.

Durante a construção, a mutação M08 (editar demanda com `with check` aberto) sobreviveu. O cenário P08 ainda era barrado, mas pela política de **leitura**, porque o `WHERE` lê a linha. Foi preciso um cenário sem filtro (P31) para provar que o `WITH CHECK` da edição também segura a troca de projeto. Resultado final: 31/31 cenários e 19/19 mutações.

## Laboratório 2: git com um repositório por projeto
`node isolamento-desenvolvedores/laboratorio/laboratorio-projetos.mjs` reaproveita a porta do laboratório anterior (R1 a R6, sem mudança) e acrescenta a **R7**: leitura só do repositório do próprio projeto. O "servidor" do laboratório chama a porta pelo `uploadpack.packObjectsHook`, antes de mandar qualquer objeto. São 13 cenários: Ana e Bruno leem e gravam só no próprio projeto, a leitura e a busca cruzadas são recusadas, e uma pessoa desligada não lê.

Limite do laboratório: os **nomes** dos ramos continuam visíveis, porque o anúncio de refs vem antes. No GitHub, um repositório privado de projeto sem acesso nem aparece (404). A identidade chega à porta por `LAB_IDENTIDADE`, como no laboratório anterior. No github.com, quem faz esse papel é o App ou a conta.

## Testes e contraprova
- `isolamento-desenvolvedores/testes/isolamento.test.mjs`: I-13 (git, 13 cenários) e I-14 (PG16, 31 cenários e 19 mutações; pulado se não houver PostgreSQL 16).
- `isolamento-desenvolvedores/testes/contraprova.mjs`: K20 (R7 desligada) e K21 (identidade inativa lendo) derrubam a suíte.
