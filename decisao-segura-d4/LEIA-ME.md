# D4 · Decisão segura do Maestro

Laboratório: banco descartável e dados fictícios. **Nada foi aplicado no HML.** Quatro entregas:

1. `825bd24` (ramo `claude/d4-decisao-segura`): correções CA-1, CA-2 e CA-3 do parecer D3 `9b43b2c`.
2. Ramo `claude/d4-estados-publicacao`, sobre a anterior: três estados separados ([ESTADOS.md](ESTADOS.md)), aprovação sem prévia visual ([CONTRATO-TECNICA.md](CONTRATO-TECNICA.md)) e contrato do D8 preservado ([EVOLUCAO-CONTRATO.md](EVOLUCAO-CONTRATO.md)). Fora desta pasta: `../compat-d1/` e `../aceite-rc2/`.
3. Ramo `claude/d4-retirada-publicacao`, sobre `f977c0e`: Novo ajuste e Desistir depois de aprovar, início exato da publicação, e `incorporada` (no `main`) separada de `publicada` (no site). Contrato para o D8 em [CONTRATO-RETIRADA.md](CONTRATO-RETIRADA.md); estados em [ESTADOS.md](ESTADOS.md).
4. Ramo `claude/d4-correcoes-rt`, sobre `1981f5f`: correções RT-1 a RT-9 do parecer D3 `cbf91c9`. Ponto a ponto em [CORRECOES-RT.md](CORRECOES-RT.md).

Nenhum arquivo de outro desenvolvedor mudou.

| Arquivo | O que faz |
|---|---|
| `sql/d4_decisao_segura.sql` | colunas da decisão, selo da apresentação, invalidação e a porta `pts_decisao_d4` |
| `sql/d4_decisao_segura_volta.sql` | reversão |
| `edge/decisao-maestro.ts`, `edge/decisao-tecnica.ts`, `edge/pts-hml-rota.patch` | rotas autenticadas, conferência do relatório técnico e a ligação na pts-hml |
| `cliente/decisao-cliente.mjs`, `cliente/decisao-tecnica-cliente.mjs` | montagem do envio visual (D8) e do técnico |
| `cliente/retirada-cliente.mjs` | envio de Novo ajuste e Desistir, e o encaixe na tela do D7 |
| `CONTRATO-D8.md`, `CONTRATO-RETIRADA.md` | contratos de integração: decisão (sem mudança) e complemento |
| `testes/`, `evidencias/` | testes, contraprovas, regressão e as saídas |

## Como cada correção foi atendida

- **CA-1.** Entrega nova, parecer novo ou commit novo no ramo derruba a aprovação: ela fica registrada em `d4_invalidacoes`, a decisão de publicação aberta é encerrada e a tarefa volta ao ciclo. Publicar confere de novo.
- **CA-2.** A decisão guarda projeto, demanda, ordem, repositório, ramo, commit, prévia, hashes e parecer. O texto completo fica dentro da cadeia encadeada e o hash dele é assinado pela passkey.
- **CA-3.** O servidor monta a prévia, emite um selo de 10 minutos e um uso, e relê o GitHub ao decidir. Comparação, decisão e custódia são gravadas na mesma transação.

## Mudanças de comportamento

1. "Aprovada" e "publicação autorizada" sem conteúdo conferido são recusadas em **qualquer** rota, inclusive a antiga `POST /pts/v1/decisoes/{id}`. Rejeitar e cancelar por ela continuam livres. `publicada` deixou de ser uma decisão: só a comprovação do servidor a registra.
2. Tarefa sem prévia visual segue pelo relatório técnico. Aprovação antiga, sem conteúdo registrado, não autoriza publicação: precisa ser refeita.
3. Qualquer parecer novo derruba a aprovação, mesmo outro APROVADO.
4. A máquina de estados ganha `publicacao_autorizada`, `incorporada` e a queda de `aprovada` e `publicacao_autorizada` para `erro`, aceita só com invalidação registrada. A cópia da IAP (D2) precisa conhecer essas passagens.

5. Depois do início da publicação, a tarefa não pode ser cancelada por nenhuma rota, e entrega nova não derruba o que está sendo publicado.
6. O conferidor de custódia (`custodia/conferir.mjs`) acusava como violação o fechamento automático de um pedido de publicação. O D1, dono do arquivo, corrigiu (RT-4); exige também `custodia/sql/d1_custodia_estados.sql`. A proposta do D4 foi [retirada](proposta-conferidor/LEIA-ME.md).
7. Tarefa travada por limite não autoriza nem inicia publicação até o Renato decidir o limite.

## Ordem de aplicação (quando autorizada) e volta

1. `d4_central_seguro.sql`, `d4_projeto_repositorio.sql`, `d4_ordem_unica.sql`.
2. `sql/d4_decisao_segura.sql` (pode repetir).
3. `edge/decisao-maestro.ts` e `edge/decisao-tecnica.ts` ao lado do `index.ts`, e o patch. Ele entra na pts-hml v2.13 e v2.14; **não** entra na v2.2 do `main` nem na consolidação do D1 (ver `../compat-d1/DIFERENCAS-PTS.md`).
4. Segredo novo `D4_GITHUB_LEITURA`, só leitura dos repositórios do Estúdio. **Não foi criado.** Sem ele, toda decisão responde 503.
5. Configuração, quando houver decisão: `d4_sites` (endereço público de cada repositório) e `d4_publicadores` (serviço que pode iniciar a publicação; vazio = só o Renato). **Não foram definidas.**

Os passos 2 a 4 têm de entrar juntos: só com o SQL, nada pode ser aprovado.

Volta: retirar a ligação da pts-hml e rodar `sql/d4_decisao_segura_volta.sql`. Havendo decisões registradas, as provas são guardadas; tarefa com publicação autorizada fica parada nesse estado até o SQL ser reaplicado. A volta reabre CA-1, CA-2 e CA-3.

## Verificação

- `bash decisao-segura-d4/testes/rodar.sh`: testes, portão do D3, contraprova na Central de antes, reversão e 159 defeitos plantados (cerca de 15 minutos; com `--sem-mutacoes`, cerca de 5).
- `bash decisao-segura-d4/testes/regressao.sh`: suítes de S20-1/S20-2 e do acionamento com este SQL por cima.
- Suíte S20 original do D3, com este SQL e o Motor `e93ad12`: mesmo resultado de antes (`evidencias/suite-d3-s20.txt`).
- Os cinco testes PTS do D3 (`evidencias/d3-pts.txt`): PTS-3 e PTS-4 passam. **PTS-1, PTS-2 e PTS-5 ficam vermelhos por desenho:** eles aprovam direto no banco, sem conteúdo, e é isso que passou a ser recusado. O que mediam está em P1 e V2 da suíte nova. O D3 precisa ajustar o preparo deles.

## O que não foi provado

Passkey, GitHub e site são fictícios; a rota rodou em Node, não em Deno; nada rodou no HML. Os demais limites estão na seção 10 do `CONTRATO-D8.md` e na seção 8 do `CONTRATO-RETIRADA.md`.
