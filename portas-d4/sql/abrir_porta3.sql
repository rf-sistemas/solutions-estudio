-- PORTAS/1 · abre a PORTA 3: a Joana pode pôr o D3 como executor. SÓ com decisão do Renato. A porta 5 (R-PTS-09) continua recusando o D3 enquanto ele for auditor.
insert into pts_hml.config (chave, valor) values ('d4_portas', '{}') on conflict (chave) do nothing;
update pts_hml.config set valor = jsonb_set(valor, '{executores}', '["desenvolvedor-3"]') where chave = 'd4_portas';
