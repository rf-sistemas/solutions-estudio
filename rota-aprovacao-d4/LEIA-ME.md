# Nova rota de aprovação e publicação sobre a Central v2.14-d3 (I-2)
D4, 25/12/2026. Laboratório. Nada foi implantado; o pacote 8712f73 não foi alterado.

## Resultado
Função, credencial e banco podem entrar sem suspender aprovações, **desde que a tela do Maestro que usa a rota nova entre antes do passo 08**.
As telas atuais chamam `POST /pts/v1/decisoes/{id}`. Depois do passo 08 esse caminho recusa aprovar e publicar, com qualquer função.
Não foi criada ponte do caminho antigo para o novo: a passkey assinaria sem cobrir o conteúdo, que é o defeito CA-3 do D3.

## O que há aqui
| Arquivo | Para quê |
|---|---|
| `edge/ligacao.patch`, `edge/maestro-pronto.ts` | o que se soma à rota já aprovada em `decisao-segura-d4/edge` |
| `montar.sh`, `encaixar.py` | montam a função a partir do git; param se algum trecho faltar ou repetir |
| `cliente/porta-maestro.mjs` | liga a tela do D7 (f1644d3) à rota, sem mudar a tela |
| `CREDENCIAL-GITHUB.md` | requisitos do segredo `D4_GITHUB_LEITURA` |
| `HASHES-MONTADAS.txt` | sha256 de cada arquivo das versões montadas |
| `testes/`, `evidencias/` | testes e saídas |

A v2.14-d3 só existe no `solutions-tests`, que é privado, e este repositório é público. Por isso aqui ficam o patch e os hashes, não a função montada:

    bash rota-aprovacao-d4/montar.sh <solutions-estudio> <solutions-tests> <pasta nova>

- `volta`: a v2.14-d3 que está no ar, byte a byte.
- `rota`: a v2.14-d3 com a rota nova (`pts-hml v2.14-d3-m1`).
- `completa`: o mesmo sobre a v2.14-d3.1 do D1, 01a09cb (`pts-hml v2.14-d3.1-m1`). Usar esta quando o D3 aprovar a 01a09cb.

## O que muda na função
1. Entram as rotas `/pts/v1/maestro/*` já aprovadas no pacote.
2. `GET /pts/v1/maestro/pronto`: diz se banco, credencial e passkey estão prontos. Só o Renato, só leitura.
3. Sem o banco instalado, a rota nova responde 501 com o motivo, em vez de "falha interna".

O canal direto do D3 e as rotas atuais não mudam: retiradas as linhas do D4, o `index.ts` volta a ser o original, byte a byte.

## Instalação sem intervalo
| # | Passo | Aprovar e publicar funcionam por |
|---|---|---|
| 1 | Implantar `rota` ou `completa`, com verify_jwt desligado como hoje | caminho atual |
| 2 | Renato cria o segredo `D4_GITHUB_LEITURA` | caminho atual |
| 3 | `/pronto` responde `pode_instalar_banco: true`. Senão, parar | caminho atual |
| 4 | Publicar a tela ligada à rota nova. Até o passo 5 ela recebe 501; a atual segue disponível | caminho atual |
| 5 | Passos 01 a 19 do pacote, na ordem do ROTEIRO-CONJUNTO | rota nova, a partir do 08 |
| 6 | `/pronto` responde `pronto: true` | rota nova |

## Volta sem intervalo
1. Desfazer o banco **primeiro**, do passo 19 ao 08 (ou ao 01). O caminho atual volta na hora.
2. Reabrir a tela atual.
3. Implantar `volta`, sempre a v2.14-d3, nunca a v2.13.
4. Apagar o segredo e revogar o token.

Voltar só a função, com o passo 08 instalado, suspende aprovar e publicar: é o próprio I-2 (teste RA-04).
As decisões já gravadas pela rota nova ficam e continuam íntegras na conferência da função antiga (teste RA-12).
Ressalva: a função antiga não examina a prova própria de uma autorização de publicação feita pela rota nova. Ela não acusa erro, só não confere esse item; a prova continua gravada e a função nova volta a conferi-la.

## Pendências antigas
Pela regra nova só se aprova o que tem entrega e parecer do D3 registrados. Uma tarefa sem isso recebe "não há entrega registrada na Central" e só pode ser rejeitada, cancelada ou entregue de novo.
As 18 tarefas de teste que aguardam no HML podem estar nessa situação. O HML não foi lido nesta ordem.

## O que falta, e de quem
| Quem | O quê |
|---|---|
| D3 | auditar este commit; concluir o parecer da 01a09cb |
| D7 e D8 | publicar a tela ligada à rota com `cliente/porta-maestro.mjs`, informando tarefa e código da demanda. Sem isso o passo 08 não deve entrar |
| D7 | pôr a ordem acima no roteiro único: função antes do banco; na volta, banco antes da função |
| D1 | confirmar a versão combinada `completa` |
| Renato | criar a credencial e autorizar o HML |

## Limites da prova
- PostgreSQL e Deno reais; GitHub, login, passkey e site são fictícios. Nenhum token real foi usado.
- A tela do D7 foi testada pela lógica (`fluxo.mjs`), não num navegador com passkey física.
- Na bancada aprovada muda uma linha: o recebimento da ordem é registrado antes da conclusão, exigência do passo 04.
- `deno check` acusa um aviso de tipo que já existe na v2.14-d3. O D4 não soma nenhum.

## Rodar os testes
    DENO=<deno 2.9.10> TESTS=<clone do solutions-tests> bash rota-aprovacao-d4/testes/rodar.sh [focais|aprovada|volta|defeitos]
