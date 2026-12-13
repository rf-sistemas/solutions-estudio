# Credenciais individuais — passo a passo para o Renato (OD 009)

> **Situação em 12/12/2026:** este roteiro (pelo computador) foi **substituído** pelo procedimento remoto com token de escopo restrito, usado e removido na OD 009 — ver `CONTRATO-ACIONAMENTO-IAP.md` §4 e `supabase/procedimentos/`. Fica como alternativa para rotação de credenciais pelo computador.

Objetivo: ligar a IA própria (IAP, do D2) ao registro do Estúdio **sem que nenhum valor secreto passe por mensagem, chat, e-mail ou pelos desenvolvedores**. Cada credencial é gerada no seu computador e colada só no painel onde ela vai morar.

**Só faça isto depois de autorizar o custo da IAP** (projeto Supabase próprio, ver o relatório da OD 009) e de o D2 terminar a implantação.

## O que você vai precisar

- O seu computador com Node 20 ou mais novo e o repositório `rf-sistemas/ia-propria-solutions` baixado.
- Acesso ao painel do Supabase (organização RF Logistica): projeto **solutions-estudio** e o projeto novo da IAP.

## Passo 1 — Gerar as credenciais (no seu computador)

```
cd ia-propria-solutions
node scripts/gerar-credenciais.mjs
```

O script grava um arquivo só seu (permissão 0600) **fora do repositório** e mostra na tela apenas o caminho dele e a "impressão SHA-256" do token. Não copie nada da tela para ninguém além dessa impressão.

## Passo 2 — Segredos da IAP (projeto novo da IAP)

No painel: projeto da IAP → **Edge Functions → Secrets**. Copie do arquivo gerado (seção A) e cadastre, um por um:

| Nome do segredo | De onde vem |
|---|---|
| `ESTUDIO_PTS_URL` | já vem preenchido no arquivo |
| `ESTUDIO_TOKEN_SERVICO` | arquivo, seção A |
| `IA_SELO_CHAVE_ID` | `k1` |
| `IA_SELO_SEGREDO` | arquivo, seção A |
| `IA_JWT_SEGREDO` | arquivo, seção A |
| `IA_ORQ_PROJETOS` | comece com `teste` (só o projeto de teste) |
| `IA_CHAVES_SELO` | ver o Passo 3 |
| `IA_PRECOS` | **não cadastre ainda** (sem preço, a IAP não chama modelo pago) |

## Passo 3 — A chave de selo do Estúdio (para a IAP conferir o motor)

No painel: projeto **solutions-estudio** → Vault (cofre de segredos) → segredo `pts_hml_hmac:solutions-estudio:k1` → copiar o valor.
Volte ao projeto da IAP e cadastre o segredo `IA_CHAVES_SELO` com o texto abaixo, trocando `VALOR` pelo que copiou:

```
{"solutions-estudio":{"k1":"VALOR"}}
```

## Passo 4 — O lado do Estúdio

1. Projeto **solutions-estudio** → Edge Functions → **pts-hml** → Secrets: cadastre `PTS_HMAC_IA_PROPRIA` com o valor de `IA_SELO_SEGREDO` (o mesmo do Passo 2).
2. Mande para o D1 **só a impressão SHA-256 do token** (a linha que o script mostrou na tela). Ela não é segredo.
3. O D1 roda no banco os três comandos da seção B do arquivo (cadastro do SHA-256, chave com `origem = env` e reativação do emissor `ia-propria`). Ele não vê nenhum segredo.

## Passo 5 — Ativação

O D2 informa a URL do `ia-orquestrador`. O D1 ativa o agente (`CONTRATO-ACIONAMENTO-IAP.md` §2.4) e roda a bateria integrada real no projeto `teste`. O provedor pago só é ligado depois, com o teto que você definir.

## Passo 6 — Limpeza

Apague o arquivo gerado no Passo 1 assim que terminar.

## Outras credenciais pendentes (independentes da IAP)

| Credencial | Para quê | Como |
|---|---|---|
| Token do GitHub do D3 (`pts_motor_github_token`) | o motor acionar a auditoria do D3 pelo `repository_dispatch` | GitHub → Settings → Developer settings → Fine-grained token, só o repositório `rf-sistemas/solutions-tests`, permissões **Contents: read** e **Actions: read and write**, validade curta. Cadastre no Vault do solutions-estudio com o nome `pts_motor_github_token`. |
| `PTS_HML_TOKEN` / `PTS_HML_HMAC` (Actions do solutions-tests) | credencial de homologação do D3 | vence em 19/12/2026; apagar do GitHub depois dessa data |

## Regras

- Nada disso vai para WhatsApp, chat ou e-mail.
- Se um valor vazar, avise o D1: ele revoga o emissor na hora (`pts_hml.revogar`) e você gera outro.
