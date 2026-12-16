-- VOLTA da v5.13 (ORD-20261216-9B25S04M · A3 registro MAESTRO). Só homologação. UMA transação.
-- A v5.13 só acrescenta; nenhuma função anterior foi trocada, então não há o que restaurar.
-- P-3: SEM drop de dados. Sai só a porta de ESCRITA (registrar_maestro e maestro_ancorar). FICAM, para auditoria:
-- eventos_maestro e maestro_ancoras (imutáveis, com as linhas), maestro_estado e maestro_conferir (só leitura), e os eventos do PTS
-- que a v5.13 gravou (o PTS é imutável e continua íntegro pela própria cadeia).
begin;
drop function if exists pts_hml.registrar_maestro(text, text, int, text, text, text, text, text, jsonb);
drop function if exists pts_hml.maestro_ancorar(text);
commit;
