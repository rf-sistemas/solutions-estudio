-- D4 · Demanda nº 20 · 3ª missão — cadastro FICTÍCIO (I-3/M-3), aplicado DEPOIS da proposta, só no Postgres descartável.
-- Ana (dono), Bruno e Carla (desenvolvimento) só no projeto 'teste'. Ninguém em 'demo-cliente': lá, todo pedido é recusado (sem cadastro).
select public.estudio_joana('autorizar_acesso', jsonb_build_object('humano', 'renato.couto', 'projeto', 'teste', 'pessoa', x.pessoa, 'papel', x.papel))
  from (values ('00000000-0000-4000-a000-00000000a001', 'dono'), ('00000000-0000-4000-a000-00000000b002', 'desenvolvimento'),
               ('00000000-0000-4000-a000-00000000c003', 'desenvolvimento')) x(pessoa, papel);
-- B-3: ciência FICTÍCIA para o projeto 'teste' (conteúdo de anexo pode ir à Joana); 'demo-cliente' fica sem
select public.estudio_joana('registrar_ciencia', '{"humano":"renato.couto","projeto":"teste"}');
