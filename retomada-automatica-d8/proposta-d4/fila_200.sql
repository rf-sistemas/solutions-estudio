-- D8 → D4 · PROPOSTA, NÃO APLICADA. pts_hml.d4_fila_classificada compara cada ordem com todas as concluídas: o custo cresce com o quadrado do histórico.
-- Medido em 26/12: HML, 236 ordens, 1,6 s (só leitura); laboratório, 1.400 ordens, 27 s. A 200 por agente em 24 h, 1.400 ordens são três dias e meio.
-- Quem usa: a rodada das janelas delegadas (candidatos_retomada) e a Joana. O índice não muda função, regra nem resultado; só evita a comparação repetida.
-- Volta: drop index pts_hml.ordens_fila_chave;
create index if not exists ordens_fila_chave on pts_hml.ordens ((coalesce(para, '?') || '|' || coalesce(tarefa, '-') || '|' || pts_hml.d4_finalidade(texto, tipo)), id) where estado = 'concluida' and tipo <> 'controle';
