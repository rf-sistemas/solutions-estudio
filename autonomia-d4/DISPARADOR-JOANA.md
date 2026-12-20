# D4 · DEV102 (quarta missão) · item 7 — Especificação do disparador periódico da Joana (para implementação pelo D1)

Referência executável: `coordenacao/disparador.mjs` (testes D-1..D-6) sobre o laço `coordenacao/laco.mjs` (N-*, R-*, L-1).
Nada aqui foi implantado, agendado ou ligado. Nenhuma credencial nova é criada por esta especificação.

## 1. O que é
Uma função agendada que faz o que a Joana faria se alguém abrisse a conversa: para cada tarefa do escopo da janela, ler a Central e
dar o próximo passo seguro (emitir pela trava, retomar pela retomada segura). Tudo que pede gente (`pedir_decisao`,
`levar_ao_renato`, `resolver_impedimento`, conferência sem porta) vira aviso, nunca ação.

## 2. Onde roda (proposta)
- Edge Function nova `joana-disparador` no mesmo projeto, chamada pelo `pg_cron` do HML a cada 5 min (o mesmo mecanismo do
  `pts-hml-janela` da v5.8). Sem VPS, sem Actions, sem relé.
- Usa as MESMAS portas da v16: `pts_central_d4` (emitir_unico, acionar_seguro, acionar_retomada, candidatos_retomada,
  historico_tarefa, parecer_autenticado), `pts_central_janela('situacao')` e `acionar()` de `pts-hml/central.ts` com `centralComTravas`.
- Assinatura das ordens: a emissão continua sendo ORD/1 assinada pela chave da Joana, que fica **só** nos segredos da função
  (nunca em banco, log, resposta ou repositório). Criar/guardar essa chave é passo do Renato, fora desta especificação.

## 3. Autorização vigente (conferida 3 vezes por rodada)
1. antes de tudo; 2. depois de tomar a vez; 3. imediatamente antes de CADA emissão ou retomada.
Vigente = existe JANELA/2 aberta (`situacao.aberta`), com `fim` adiante da margem (10 min) e **escopo fechado** (lista de tarefas).
As tarefas da rodada são só as do escopo. Sem isso, a rodada termina sem efeito (D-1, E-1, E-2). A janela fechar no meio da
rodada recusa a ação seguinte antes de sair (D-5). A política do agente e o gatilho `acionamento_guarda` continuam sendo a última
barreira no banco (E-1..E-3): o disparador nunca é a única defesa.

## 4. Controle de concorrência
- **Uma rodada por vez** ("vez" com prazo): `tomar(dono, ttl=300 s)` só se livre ou vencida; `soltar(dono)` no `finally`.
  Proposta de implementação no banco (D1): tabela `pts_hml.disparador_vez(id int primary key check (id = 1), dono text, ate timestamptz)`
  com `insert … on conflict (id) do update … where disparador_vez.ate < now() or disparador_vez.dono = excluded.dono returning dono`.
  Não usar advisory lock de sessão: pelo PostgREST cada chamada é uma transação separada.
- **Dentro da rodada**, as travas do banco já serializam o que importa: chave (duplicidade, X-2, H3-X) e agente (acionamento, X-5).
  Duas rodadas que escapem da vez (relógio, bug) continuam sem duplicar ordem nem acionar em dobro (X-3, X-5).

## 5. Recuperação
- O laço não guarda estado: o próximo passo é recalculado do histórico INTEIRO da tarefa (H-2) a cada rodada.
- Queda entre emitir e acionar → a rodada seguinte retoma a MESMA ordem (R-1). Queda no acionamento → a Central reaciona 1 vez e o
  laço não aciona em dobro (R-2). Sessão do agente parada → decisão (R-3). Reinício a cada passo = mesmo resultado (R-4).
- Queda segurando a vez → o prazo vence e a próxima rodada assume (D-4).

## 6. Limites que o disparador NÃO muda
- Não abre janela (passkey do Renato), não muda política, não desbloqueia agente, não cria credencial.
- APROVADO só leva ao Renato (H-6); CORRIGIR só devolve ao D1 se o parecer tiver vínculo V-1..V-4 e (no modo estrito) chegar pelo
  canal direto Ed25519 (V-5). Entrega com commit do D3 não vai ao D3 (V-6).
- Interruptor: `config.d4_disparador = {"ligado": false}` de fábrica; a rodada lê o interruptor antes de tudo (proposta para o D1).

## 7. Critério de aceite (para o D1)
D-1..D-6 portados para Deno; N-1/N-2/R-1..R-4 e E-1..E-3 rodando contra o HML **num ensaio autorizado** (H-5), sem fixture.
