# Plano de isolamento efetivo das permissões individuais no GitHub (DEV102 etapa 2, entrega 2, item 7)

**Situação: PLANO.** Nada aqui foi configurado. Cada passo muda permissão ou cria credencial, então só avança com decisão do Renato.

## O problema
Todas as sessões (D1, D3, D7, threads de projeto) e o próprio Renato usam o GitHub como `RFLOGISTICA`, pelo app Claude. O escopo do app é da conta, não do agente: uma sessão alcança e grava em todos os repositórios selecionados, inclusive os de clientes. Hoje a separação entre agentes existe só (a) no ambiente de cada rotina, que escolhe os repositórios, e (b) nas chaves Ed25519 de cada agente. No GitHub, o login não prova quem fez o quê.

## Camadas propostas, da mais barata para a mais forte
| Camada | O que faz | Muda permissão? | Credencial nova? | Custo | Fecha o quê |
|---|---|---|---|---|---|
| **G0** (pronta nesta entrega) | O registro declara o alcance de cada agente. A M1 compara o que está declarado com as fontes e lista o que é desconhecido. | Não | Não | Zero | Torna a divergência visível. Não impede nada. |
| **G1** Rulesets | Rulesets de repositório (em repositório público, em qualquer plano; nos privados, exigem o Team): proteger `main`, `od*`, `ponte-agentes` e as tags `canal/*`. Na `main`: PR obrigatório **e verificação obrigatória do validador** (`registro-validar`), **sem revisão por CODEOWNERS**, porque todos os PRs são do RFLOGISTICA e o autor não aprova o próprio PR (C-8). Push ruleset não entra: só existe em repositório privado ou interno, e o `solutions-estudio` é público. | Sim | Não | Zero no público; Team nos privados | Nenhuma sessão grava direto nos ramos que importam. Ainda não separa um agente do outro. |
| **G2** Rotinas com alcance mínimo | Cada rotina com só os repositórios do `alcance` do registro, sem conectores. A prova de alcance (ler, gravar no certo e ser recusada no errado) é registrada. Já é assim para o D1 e o D3. | Não no GitHub | Não | Zero | Uma rotina não toca o repositório de outra. Não cobre sessões interativas. |
| **G3** Assinatura de commit por agente | Cada agente assina os commits com um par Ed25519 **próprio para commits**. O registro gera o `allowed_signers` do git (já implementado: `gerar allowed_signers`). A M1 confere: commit em `claude/<agente>-*` ou `entrega/…` sem assinatura válida do dono = alerta. | Não | Sim, um par por agente | Zero | Autoria individual verificável offline, sem conta nova. Detecta, não bloqueia. |
| **G4** Um GitHub App por agente | Um app por agente, instalado só nos repositórios do seu alcance, com permissão mínima (por exemplo, `contents: write`). Rulesets por padrão de ramo (`claude/d3-*` e outros) com o app do dono na lista de bypass e o resto bloqueado. As listas de bypass aceitam GitHub Apps. | Sim | Sim, a chave privada do app fica na rotina | Zero | Isolamento real por agente no GitHub: um agente não consegue gravar no espaço do outro. |
| G4-alt Conta por agente | Uma conta GitHub de máquina por agente, membro da organização com acesso mínimo. | Sim | Sim | Um assento do Team por conta | O mesmo que o G4, com custo mensal e mais contas para guardar. Conferir os termos do GitHub sobre contas de máquina antes. |

## Recomendação
G1, depois G3, depois G4. O G1 não custa nada e fecha o risco maior (gravação direta em `main` e em `custodia/`). O G3 dá autoria individual sem conta nova. O G4 dá o isolamento efetivo pedido, sem custo de assento. O G4-alt só se o G4 não couber nas rotinas.

## Entrega 4 (C-8 do parecer D3 66a4c42)
- **Sem CODEOWNERS.** A revisão obrigatória sai do G1 enquanto todos os PRs forem do RFLOGISTICA. Entra no lugar a verificação obrigatória do validador: `isolamento/registro-validar.yml` (inerte) e a regra `required_status_checks` no rascunho `isolamento/g1-solutions-estudio-main.json`.
- **Bypass de administrador também não serve**: valeria para as sessões, que são o mesmo usuário.
- **Plano da organização: NÃO VERIFICADO.** Esta sessão só alcança rotas de repositório. Só o Renato vê o plano, em Settings → Billing and plans da organização `rf-sistemas`.
  - Até lá, "custo zero" vale só para o `solutions-estudio` (público).
  - Nos privados, o custo real dos rulesets é o plano Team, US$ 4 por usuário por mês no preço de tabela, a conferir em github.com/pricing.
- **Ordem recomendada** (igual à do D3):
  1. G2 (segregação por repositório: um repositório privado só do D3 e listas de repositórios por ambiente, S-1 a S-6);
  2. G1 no `solutions-estudio`;
  3. G3 com chave de commit própria (`finalidade: "commit"`; o `allowed_signers` já não emite chave de ponte nem de canal);
  4. prova do G4.
- **Prova antes de aplicar**: aplicar cada ruleset primeiro num repositório descartável (já existe `rf-sistemas/maestro-b4-prova-descartavel`), por decisão do Renato. O D7 não aplica nada.

## Detalhe de G1, G3 e G4: custos, requisitos e reversão (entrega 3, item 5)

**Fatos conferidos em 20/12/2026:**
- `solutions-estudio` é **público**. `solutions-tests`, `maestro-canal` e `ia-propria-solutions` são **privados**. Os quatro são da organização `rf-sistemas`.
- O plano da organização **não pôde ser lido**: esta sessão só alcança rotas de repositório. Saber se o plano é Free ou Team é a primeira decisão, porque define o custo.
- Na `main` do `solutions-estudio` houve 8 commits diretos (sem PR) desde 15/12, de sessões e do D1, além dos PRs #4 e #5.

### G1 — rulesets (proteção de ramos e tags)
| | |
|---|---|
| **O que entra** | `main`: só por PR, sem apagar e sem reescrever (`isolamento/g1-solutions-estudio-main.json`). `ponte-agentes`, `od*` e `custodia-proposta`: sem apagar e sem reescrever, mas com push normal, porque a ponte v2 grava direto (`isolamento/g1-solutions-estudio-ramos.json`). Tags `canal/*` no `maestro-canal`: sem apagar e sem mover. |
| **Requisitos** | Administrador da organização (Renato) aplica pela interface ou pela API. **Sem bypass**: com bypass para administrador, as sessões (que são o RFLOGISTICA) passariam também. Os agentes passam a abrir PR para a `main` em vez de gravar direto, e as instruções das rotinas que gravam na `main` precisam dizer isso antes. |
| **Custo** | **Zero** no `solutions-estudio`, porque rulesets em repositório público existem em todos os planos. Nos privados (`solutions-tests`, `maestro-canal`, `ia-propria-solutions`), exige o **GitHub Team**: US$ 4 por usuário por mês no preço de tabela (conferir em github.com/pricing). Com um usuário humano, é 1 assento. Se a organização já estiver no Team, o custo é zero. |
| **O que fecha** | Push direto e reescrita de histórico na `main`, apagamento dos ramos de operação e movimento das tags do canal. |
| **O que NÃO fecha** | O **merge** por sessão. O PR é aberto e mesclado pela mesma conta (B-4/S-6 do D3), e aprovação obrigatória não serve porque o autor não aprova o próprio PR. Fechar isso pede uma segunda conta administradora (S-6) ou o G4. |
| **Reversão** | Imediata e sem perda: `enforcement: disabled` ou apagar o ruleset. Nenhum dado muda. O modo "evaluate" (testar sem bloquear) só existe no Enterprise, então o teste é aplicar em `active` num ramo de ensaio primeiro. |

### G3 — assinatura de commit por agente
| | |
|---|---|
| **O que entra** | Um par Ed25519 **só para commits**, por agente (por exemplo `d1-commit`, `d3-commit`). Cada um é cadastrado como identidade com autoridade `registro`, gerado no aparelho do Renato, com a privada no ambiente da rotina. O registro gera o `allowed_signers` (`gerar allowed_signers`, já pronto). A M1 roda `git verify-commit` nos ramos `claude/<agente>-*` e alerta quando falta assinatura do dono. |
| **Requisitos** | Identidade com `finalidade: "commit"` no registro (C-6): o `allowed_signers` só emite essas, e uma chave de commit não pode servir a canal nem ser D3-CHAVE/1. Git 2.34 ou mais novo na rotina, com `gpg.format=ssh`, `user.signingkey` e `commit.gpgsign=true`. É uma **credencial nova por agente** (decisão do Renato). Nas instruções de cada rotina, uma linha de configuração. Uma regra de M1 nova (verificação de assinatura) com teste. |
| **Custo** | **Zero**: não usa conta, plano nem minutos além dos da M1. |
| **Limite** | O selo "Verified" do GitHub **não separa agentes**: todos usam a mesma conta, e qualquer chave cadastrada nela dá "Verified". A separação vem da conferência offline contra o `allowed_signers` do registro. Detecta, não bloqueia. Não usar a regra `required_signatures` do GitHub: ela aceitaria a chave de qualquer agente e bloquearia os commits das sessões interativas sem chave. |
| **Reversão** | Revogar a identidade no registro (evento `revogacao`), tirar a variável da rotina e desligar a verificação na M1. Os commits já assinados continuam válidos como histórico. Nada no GitHub a desfazer. |

### G4 — um GitHub App por agente
| | |
|---|---|
| **O que entra** | Um GitHub App por agente, sem webhook, com permissões mínimas (`contents: write`; `pull_requests: write` só se o agente abre PR; `metadata: read`). Cada app é instalado só nos repositórios do `alcance` do agente no registro. Rulesets por padrão de ramo (`claude/d3-*` e outros) com `creation` e `update` bloqueados e **só o app do dono** no bypass (`isolamento/g4-exemplo-solutions-tests-d3.json`). |
| **Requisitos** | O Renato cria e instala os apps como dono da organização. A chave privada de cada app vai para o ambiente da rotina do agente (**credencial nova**). A rotina troca um JWT por um token de instalação de 1 hora e grava com ele. **Antes de adotar, é obrigatória uma prova de viabilidade**: a rotina do Claude Code precisa conseguir gravar com um token próprio, e não só pela integração do Claude. Esta sessão não pode testar isso sem criar credencial. Nos repositórios privados, o G1 (rulesets) já exige o Team. |
| **Custo** | Os GitHub Apps **não têm custo**. O custo é o do Team para os rulesets nos repositórios privados (o mesmo do G1, não soma). No `solutions-estudio`, público, é zero. |
| **O que fecha** | Um agente não grava no espaço de outro, nem pela conta compartilhada: o RFLOGISTICA também fica fora dos ramos `claude/d3-*`. Isso dá a independência do auditor e do revisor (S-5 do D3) sem repositório novo. |
| **Reversão** | Em camadas, todas imediatas: `enforcement: disabled` no ruleset (as rotinas voltam a gravar pela integração do Claude); suspender ou desinstalar o app (o token para de valer em até 1 hora); revogar a chave privada do app. A ordem segura é ruleset primeiro, app depois. |

### Resumo de custo
| Plano atual da organização | G1 | G3 | G4 |
|---|---|---|---|
| Free | zero no `solutions-estudio`; nos privados, exige Team (US$ 4 por usuário por mês) | zero | zero no `solutions-estudio`; nos privados, o mesmo Team do G1 |
| Team | zero | zero | zero |

## Limites que continuam
- O administrador da organização sempre pode mudar rulesets e apps. Mitigação: um só administrador (Renato) e o log de auditoria da organização.
- No G3, reaproveitar a chave da ponte ou do canal para assinar commit misturaria funções. Por isso o par de commit é separado. A chave da D3-CHAVE/1 (`d3c1`) **nunca** entra no `allowed_signers`: teste E2-22.
- Sessões interativas (como esta do D7) seguem com o escopo da conta até o G4.

## Fontes
- [About rulesets — GitHub Docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets): rulesets em repositórios privados com Pro, Team e Enterprise Cloud; push rulesets no Team para repositórios privados e internos; bypass para papéis, times ou GitHub Apps; padrões `fnmatch` para ramos e tags.
