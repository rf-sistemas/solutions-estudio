-- Volta de guarda.sql: tira os 2 gatilhos e as 2 funções. Nada mais foi criado ou mudado. Pode rodar com janela aberta.
begin;
drop trigger if exists d1_acionamento_exclusivo on pts_hml.acionamentos_central;
drop trigger if exists d1_sessao_efetiva on pts_hml.ordem_atividade;
drop function if exists pts_hml.d1_acionamento_exclusivo();
drop function if exists pts_hml.d1_sessao_efetiva();
commit;
