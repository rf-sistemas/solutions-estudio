# D4 · Decisão segura do Maestro (CA-1, CA-2, CA-3 do parecer D3 `9b43b2c`)

Laboratório: banco descartável e dados fictícios. **Nada foi aplicado no HML.** Ramo `claude/d4-decisao-segura`, base `710d7ef` (S20-1 e S20-2). Só esta pasta foi criada; nenhum arquivo existente mudou.

| Arquivo | O que faz |
|---|---|
| `sql/d4_decisao_segura.sql` | colunas da decisão, selo da apresentação, invalidação e a porta `pts_decisao_d4` |
| `sql/d4_decisao_segura_volta.sql` | reversão |
| `edge/decisao-maestro.ts`, `edge/pts-hml-rota.patch` | rota autenticada e a ligação dela na pts-hml |
| `cliente/decisao-cliente.mjs` | montagem do envio, para o D8 |
| `CONTRATO-D8.md` | contrato de integração |
| `testes/`, `evidencias/` | testes, contraprovas, regressão e as saídas |

## Como cada correção foi atendida

- **CA-1.** Entrega nova, parecer novo ou commit novo no ramo derruba a aprovação: ela fica registrada em `d4_invalidacoes`, a decisão de publicação aberta é encerrada e a tarefa volta ao ciclo. Publicar confere de novo.
- **CA-2.** A decisão guarda projeto, demanda, ordem, repositório, ramo, commit, prévia, hashes e parecer. O texto completo fica dentro da cadeia encadeada e o hash dele é assinado pela passkey.
- **CA-3.** O servidor monta a prévia, emite um selo de 10 minutos e um uso, e relê o GitHub ao decidir. Comparação, decisão e custódia são gravadas na mesma transação.

## Mudanças de comportamento

1. "Aprovada" e "publicada" sem conteúdo conferido são recusadas em **qualquer** rota, inclusive a antiga `POST /pts/v1/decisoes/{id}`. Rejeitar e cancelar por ela continuam livres.
2. Tarefa sem prévia visual, e aprovação antiga sem conteúdo, não podem ser aprovadas nem publicadas por este caminho. Precisa de decisão do Renato antes do HML.
3. Qualquer parecer novo derruba a aprovação, mesmo outro APROVADO.
4. A máquina de estados ganha `aprovada → erro`, aceita só com invalidação registrada. A cópia da IAP (D2) precisa conhecer essa passagem.

## Ordem de aplicação (quando autorizada) e volta

1. `d4_central_seguro.sql`, `d4_projeto_repositorio.sql`, `d4_ordem_unica.sql`.
2. `sql/d4_decisao_segura.sql` (pode repetir).
3. `edge/decisao-maestro.ts` ao lado do `index.ts` e o patch. Ele entra na pts-hml v2.13 e v2.14; **não** entra na v2.2 do `main` nem na consolidação do D1.
4. Segredo novo `D4_GITHUB_LEITURA`, só leitura dos repositórios do Estúdio. **Não foi criado.** Sem ele, toda decisão responde 503.

Os passos 2 a 4 têm de entrar juntos: só com o SQL, nada pode ser aprovado.

Volta: retirar a ligação da pts-hml e rodar `sql/d4_decisao_segura_volta.sql`. Havendo decisões registradas, as provas são guardadas. A volta reabre CA-1, CA-2 e CA-3.

## Verificação

- `bash decisao-segura-d4/testes/rodar.sh`: testes, contraprova na Central de antes, reversão e 52 defeitos plantados (cerca de 4 minutos; com `--sem-mutacoes`, menos de 1).
- `bash decisao-segura-d4/testes/regressao.sh`: suítes de S20-1/S20-2 e do acionamento com este SQL por cima.
- Suíte S20 original do D3, com este SQL e o Motor `e93ad12`: mesmo resultado de antes (`evidencias/suite-d3-s20.txt`).
- Os cinco testes PTS do D3 (`evidencias/d3-pts.txt`): PTS-3 e PTS-4 passam. **PTS-1, PTS-2 e PTS-5 ficam vermelhos por desenho:** eles aprovam direto no banco, sem conteúdo, e é isso que passou a ser recusado. O que mediam está em P1 e V2 da suíte nova. O D3 precisa ajustar o preparo deles.

## O que não foi provado

Passkey e GitHub são fictícios; a rota rodou em Node, não em Deno; nada rodou no HML. Os demais limites estão na seção 10 do contrato.
