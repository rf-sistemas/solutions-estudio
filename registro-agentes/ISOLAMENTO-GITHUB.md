# Plano de isolamento efetivo das permissões individuais no GitHub (DEV102 etapa 2, entrega 2, item 7)

**Situação: PLANO.** Nada aqui foi configurado. Cada passo muda permissão ou cria credencial, então só avança com decisão do Renato.

## O problema
Todas as sessões (D1, D3, D7, threads de projeto) e o próprio Renato usam o GitHub como `RFLOGISTICA`, pelo app Claude. O escopo do app é da conta, não do agente: uma sessão alcança e grava em todos os repositórios selecionados, inclusive os de clientes. Hoje a separação entre agentes existe só (a) no ambiente de cada rotina, que escolhe os repositórios, e (b) nas chaves Ed25519 de cada agente. No GitHub, o login não prova quem fez o quê.

## Camadas propostas, da mais barata para a mais forte
| Camada | O que faz | Muda permissão? | Credencial nova? | Custo | Fecha o quê |
|---|---|---|---|---|---|
| **G0** (pronta nesta entrega) | O registro declara o alcance de cada agente. A M1 compara o que está declarado com as fontes e lista o que é desconhecido. | Não | Não | Zero | Torna a divergência visível. Não impede nada. |
| **G1** Rulesets | Rulesets de repositório (disponíveis em repositórios privados no plano Team): proteger `main`, `od*`, `recibos`, `ponte-agentes` e as tags `canal/*`; exigir PR com revisão do Renato (CODEOWNERS) para `custodia/` e `registro-agentes/`; push ruleset bloqueando `.github/workflows/` fora de PR. | Sim | Não | Zero | Nenhuma sessão grava direto nos ramos que importam. Ainda não separa um agente do outro. |
| **G2** Rotinas com alcance mínimo | Cada rotina com só os repositórios do `alcance` do registro, sem conectores. A prova de alcance (ler, gravar no certo e ser recusada no errado) é registrada. Já é assim para o D1 e o D3. | Não no GitHub | Não | Zero | Uma rotina não toca o repositório de outra. Não cobre sessões interativas. |
| **G3** Assinatura de commit por agente | Cada agente assina os commits com um par Ed25519 **próprio para commits**. O registro gera o `allowed_signers` do git (já implementado: `gerar allowed_signers`). A M1 confere: commit em `claude/<agente>-*` ou `entrega/…` sem assinatura válida do dono = alerta. | Não | Sim, um par por agente | Zero | Autoria individual verificável offline, sem conta nova. Detecta, não bloqueia. |
| **G4** Um GitHub App por agente | Um app por agente, instalado só nos repositórios do seu alcance, com permissão mínima (por exemplo, `contents: write`). Rulesets por padrão de ramo (`claude/d3-*` e outros) com o app do dono na lista de bypass e o resto bloqueado. As listas de bypass aceitam GitHub Apps. | Sim | Sim, a chave privada do app fica na rotina | Zero | Isolamento real por agente no GitHub: um agente não consegue gravar no espaço do outro. |
| G4-alt Conta por agente | Uma conta GitHub de máquina por agente, membro da organização com acesso mínimo. | Sim | Sim | Um assento do Team por conta | O mesmo que o G4, com custo mensal e mais contas para guardar. Conferir os termos do GitHub sobre contas de máquina antes. |

## Recomendação
G1, depois G3, depois G4. O G1 não custa nada e fecha o risco maior (gravação direta em `main` e em `custodia/`). O G3 dá autoria individual sem conta nova. O G4 dá o isolamento efetivo pedido, sem custo de assento. O G4-alt só se o G4 não couber nas rotinas.

## Limites que continuam
- O administrador da organização sempre pode mudar rulesets e apps. Mitigação: um só administrador (Renato) e o log de auditoria da organização.
- No G3, reaproveitar a chave da ponte ou do canal para assinar commit misturaria funções. Por isso o par de commit é separado. A chave da D3-CHAVE/1 (`d3c1`) **nunca** entra no `allowed_signers`: teste E2-22.
- Sessões interativas (como esta do D7) seguem com o escopo da conta até o G4.

## Fontes
- [About rulesets — GitHub Docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets): rulesets em repositórios privados com Pro, Team e Enterprise Cloud; push rulesets no Team para repositórios privados e internos; bypass para papéis, times ou GitHub Apps; padrões `fnmatch` para ramos e tags.
