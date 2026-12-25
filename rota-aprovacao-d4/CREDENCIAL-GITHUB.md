# Credencial de leitura do GitHub para a nova aprovação (I-2)
D4, 25/12/2026. Requisitos apenas. Nenhuma credencial foi criada, pedida ou configurada.

## O que criar
| Item | Valor |
|---|---|
| Tipo | Token pessoal de acesso refinado (fine-grained). O código usa um token fixo; GitHub App não é aceito nesta versão |
| Dono dos recursos | organização `rf-sistemas` |
| Repositórios | somente `solutions-estudio` (entregas e telas) e `solutions-tests` (pareceres do D3, privado) |
| Permissão | **Contents: Read-only**. Metadata: Read-only entra sozinha. Nenhuma outra |
| Validade | definida; sugestão de 90 dias, com lembrete para trocar antes |
| Onde fica | segredo da Edge Function no Supabase, com o nome `D4_GITHUB_LEITURA` |
| Quem cria | Renato, na conta que ele escolher com acesso aos dois repositórios |

Nunca marcar escrita, Actions, Workflows, Administration ou "todos os repositórios". O valor não deve ir para conversa, nota, commit ou relatório.

## Por que basta "Contents: Read-only"
A função só faz três consultas, todas GET: ler um arquivo num commit, ler a ponta de um ramo e comparar dois commits.
As três estão na lista de Contents, acesso de leitura, da documentação do GitHub
(dados em `github/docs`, `src/github-apps/data/fpt-2022-11-28/fine-grained-pat-permissions.json`, lidos em 25/12/2026).
Não foi feito teste com um token real: isso só acontece na conferência abaixo, depois que o Renato criar o segredo.

Se a organização exigir aprovação de tokens refinados, um dono aprova antes de o token funcionar. O limite padrão de validade é de 366 dias.

## Consumo
Medido no laboratório: 7 leituras para abrir, 7 para decidir, 11 para iniciar a publicação e 4 para comprovar.
Do aviso à publicação são 43 leituras. O limite do GitHub para token pessoal é de 5.000 por hora. Não há custo por leitura.

## Como conferir, sem mostrar o valor
`GET /pts/v1/maestro/pronto`, com o login do Renato. Só lê e não grava nada. O esperado antes de instalar o banco:

    pode_instalar_banco: true · pronto: false · banco: "não instalado (passo 08)" · passkey_fixada: true
    repositorios: os dois com "lido" · credencial_vence: a data de validade

| Resposta | Significa |
|---|---|
| "o servidor não tem acesso de leitura ao GitHub" | o segredo não existe ou está vazio |
| "o GitHub respondeu 401" | valor errado, vencido ou revogado |
| "o GitHub respondeu 403" | limite de uso, ou política da organização |
| "sem acesso (404)" | o repositório não foi incluído no token, ou falta aprovação |

## Se faltar, vencer ou for revogada
Com o passo 08 instalado, aprovar e publicar param (503, com o motivo) e nada fica gravado pela metade. Rejeitar e cancelar pelo caminho atual continuam.
Troca: criar o novo token, gravar no mesmo segredo, conferir em `/pronto` e só então revogar o antigo.
Volta: apagar o segredo e revogar o token, depois de desfazer o banco.
