-- PORTAS/1 · abre a PORTA 6: conversa do projeto teste recebe tarefa do mr, só de missão ativa do titular nessa conversa. SÓ com decisão do Renato.
insert into pts_hml.config (chave, valor) values ('d4_portas', '{}') on conflict (chave) do nothing;
update pts_hml.config set valor = jsonb_set(valor, '{vinculos}', '["teste>mr"]') where chave = 'd4_portas';
