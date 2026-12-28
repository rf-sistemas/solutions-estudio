# Liberação por sistema na Central (D4, 28/12/2026) · PORTAS/2
Entra no lugar da PORTAS/1 (`6fb1819`), que nunca foi instalada. Base: pareceres do D3 (solutions-tests `9705800` e `07bd34a`) e C1–C3 do D1 (`6064457`).
**Laboratório. Nada foi instalado, publicado ou aberto.**

## A ideia
Uma tabela só, `pts_hml.liberacoes`, diz o que cada sistema pode: módulo, código, repositório, ambiente, executores, auditor, conversas, dados, quem liberou, motivo, quando e validade.
Sem liberação em vigor, a Central responde como hoje. `teste`, `sol` e `iap` não mudam. Sistema novo não pede código novo: pede cadastro com repositório e o ato do Renato.

| Condição do D3 | Como ficou |
|---|---|
| L-1 | Substitui a PORTAS/1; resolve P-1 a P-4 |
| L-2 | Todos os campos; executor nunca é o auditor, nem do mesmo emissor |
| L-3 | Só o login do Renato libera ou revoga. Chave de serviço, agente e escrita direta na tabela são recusados. Revogar vale na hora; a tarefa em curso segue até o fim |
| L-4 | Liberação por módulo. Sistema inteiro só com `sistema_inteiro: true` |
| L-5 | Criação, vínculo, repositório, emissores e `d4_pode` leem a tabela. Retorno, despertar e registro nativo leem na C3-B |
| L-6 | Sem repositório no cadastro, não libera |
| L-7 | Segundo sistema ou módulo só com `piloto_concluido: true` |

| Achado | Como ficou |
|---|---|
| P-1, P-3, P-4 | Em sistema liberado, a tarefa só nasce de etapa pendente de missão ativa do Renato, com o executor, o auditor, o módulo e a conversa da liberação. Um gatilho em `pts_hml.tarefas` vale para qualquer caminho, inclusive a credencial própria do D1 |
| P-2 | `dados_sensiveis` vem da liberação. `ficticios`: a ordem sai sempre com a proibição de dado real (não repete se o texto do D1 já traz). `reais`: marca ligada, e executor, auditor e revisor têm de processar dentro (R-PTS-04) |

## Contrato (o que muda para a C1–C3)
`pts_hml.d4_pode(p)`: entrada `{executor, projeto, projeto_conversa, modulo}`. **Só `modulo` é novo.** Saída igual à anterior, com `contrato: 'PORTAS/2'` e, quando há liberação, `liberacao {id, projeto, modulo, codigo, repositorio, ambiente, executores, auditor, conversas, dados, liberado_em, expira_em, em_vigor}`.
Sem o módulo, liberação por módulo responde fechado e diz o que falta.
- **Fonte de executor e auditor:** a liberação, nos sistemas que passam por ela. A tabela `competencias` continua valendo para `teste` e `sol` e para os nomes. Se as duas divergirem, a tarefa é recusada, sem troca em silêncio.
- **Ajuste pronto:** `node para-d1/ajustar.mjs <pasta joana-coordenadora-20261228>` muda 12 trechos em 3 arquivos da `6064457` e PARA se algum não casar.
- **Para a C3-B:** `pts_hml.d4_liberacao(projeto, modulo)` (em vigor) e `pts_hml.d4_liberacao_da_tarefa(tarefa)` (a que autorizou a tarefa, mesmo revogada depois).

## Quem executa e quem audita
**Decisão do Renato (28/12, 19h26): na NAFS o D1 desenvolve e o D3 audita, e ele quer vários desenvolvedores no mesmo sistema (mutirão).** Substitui a escolha das 18h22.
`executores` é uma lista: uma liberação só atende D1, D2 e D4 a D8, com o D3 auditando todos. Cada etapa sai para um. Executor não audita a própria entrega nem a do colega (P-25). Desligar um não para os outros; mudar o time é revogar e liberar de novo, sem perder a tarefa em curso (P-26). Isso já estava no SQL do `f6dfb35`; aqui entraram só provas e texto.
**O mutirão ainda depende de peças de fora:** cadastro de D4 a D8 instalado e ligado (sem ele, liberar com o nome deles é recusado) e o D2 ligado; C3-B, para o retorno de D4 a D8; e etapas em paralelo, porque a missão hoje faz uma por vez.
`sql/04_encaixe_auditor.sql` faz a R-PTS-09 valer por sistema. O D3 não sai da lista de auditores: em `teste`, `sol` e `iap` ele continua só auditor. Onde a liberação o nomeia executor, quem registra a auditoria independente é o auditor dela. Ninguém audita a própria entrega.
Os papéis seguem configuráveis: a ordem inversa também passa (P-21), mas pediria trocar os papéis no retorno, hoje fixos.

## Ato do Renato
`public.central_liberacao('liberar' | 'revogar' | 'listar', p)`, com o login dele no Estúdio. **Ainda não há tela para isso.** Exemplo do piloto com o D1; para o mutirão, a lista leva os outros nomes:
`{"projeto":"mr","modulo":"nafs","repositorio":"rf-sistemas/contas-por-empresa","executores":["dev1-claude"],"auditor":"desenvolvedor-3","conversas":["teste"],"dados":"ficticios","dias":30,"motivo":"piloto da NAFS"}`

## Provas (`evidencias/`)
| Prova | Resultado |
|---|---|
| Liberação sobre as funções da Central, conferidas por md5 com o HML | 26 de 26 |
| Suíte do D1 com a Central real, pacote dele sem mudança, sistema inteiro | 22 de 22 |
| Suíte do D1 com o ajuste, só o módulo `nafs` | 22 de 22 |
| Defeitos plantados | 93 de 93 pegos |

Duas expectativas da suíte do D1 foram trocadas, à vista em `testes/suite-d1.mjs`: a E-11 (plano não põe o D1 onde a liberação diz D3) e, só na rodada com o ajuste, a E-06.
Simulados: cadastro de D2 e D4 a D8 (P-25, P-26), login, saldo da Central e plano do modelo. Repetir: `SOLUTIONS_TESTS=<clone> bash testes/rodar.sh` e `bash testes/defeitos.sh`.

## Correções do D3 (28/12, sobre a `aef4adf`)
| Defeito | Correção |
|---|---|
| O operador humano não alcançava o sistema liberado: o Renato recebia 404 ao cancelar, e a tarefa em curso nunca terminava | Alcance dado e retirado junto com a liberação; `d4_pode` fecha se faltar (P-17) |
| Revogar um módulo com outro em vigor deixava o alcance de quem saiu | Sai na hora, ou no fim da tarefa dele (P-18) |
| Duas criações simultâneas passavam na mesma etapa | Uma por vez em cada missão (P-19) |
| Módulo fora do padrão dava erro cru do banco | 422 com o motivo (P-20) |

## Pontos de desenho do parecer (af1f72b), resolvidos aqui
| Ponto | Como ficou |
|---|---|
| Revisor sem alcance | O `revisor-auto` entra e sai com a liberação; `d4_pode` fecha se faltar. A tarefa vai até a aprovação do Renato (P-21) |
| Dado real com auditor de fora | Recusado. A lista de agentes internos é `config.agentes_internos`; sem ela, só a IA própria. Hoje nenhum trio atende, então `reais` fica fechado (P-07) |
| Tarefa anterior à liberação | Não anda por ela: agentes e Joana recebem 403, só o Renato encerra (P-22) |
| Texto da etapa | A tarefa só nasce com a intenção que o banco abre dentro do registro da etapa, com o objetivo dela. Por fora, nem a chave de serviço cria (P-23) |

## Correção do D3 sobre o 4111c44
**X-1:** o contorno e o "retome a missão" (C4) abrem outra tarefa para a mesma etapa e deixam a anterior aberta. A liberação respondia "a etapa já tem tarefa em curso" e a missão ficava parada sem fim em sistema liberado. Agora a tarefa anterior deixa de ocupar a etapa quando o ciclo a encerrou no titular **e** nenhuma ordem dela anda na Central (`d4_tentativa_encerrada`, P-24). Fica: a tarefa antiga continua aberta até o Renato encerrar, e conta para a volta e para o alcance.

## Instalar (só com parecer do D3 e autorização do Renato)
1. `psql -1 -v ON_ERROR_STOP=1 -f`, um por vez: `sql/01_liberacao`, `02_encaixe_criacao`, `03_encaixe_vinculo`, `04_encaixe_auditor`. Base diferente da de 28/12 PARA.
2. `sql/conferir.sql`. Volta: `sql/volta.sql`; PARA com liberação não revogada ou tarefa em curso, e guarda o registro das liberações.

## Limites
- O módulo é o declarado na etapa. O repositório do MR é um só: a liberação não impede, sozinha, mexer em arquivo de outro módulo. Isso fica com a auditoria da entrega.
- Quem tem a senha do banco pode simular o login do Renato. A trava vale para agentes, chave de serviço e telas.
- No vencimento, a criação fecha na hora; `projetos_hml` e emissores só são limpos no próximo ato ou fim de tarefa.
- Falta para o piloto: S-1 a S-3 da C1–C3, C3-B, tela do ato, acesso das rotinas ao `contas-por-empresa`, porta 1 (`missao_projetos_alvo`) e a credencial `d3-hml`, que vence em 31/12.
