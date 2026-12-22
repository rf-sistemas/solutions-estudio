-- D4 · Demanda 20 · PASSO 8 — encerramento da 1ª utilização (só LEITURA). Troque <INÍCIO> pela hora de início do teste (ISO, UTC).
select public.estudio_joana('versao');                                                   -- contrato estudio_joana/4
select public.estudio_joana('conferir_cadeia');                                          -- ok:true
select count(*) as pedidos_ao_motor from public.pedidos where criado_em > '<INÍCIO>';     -- 0 (nada foi ao Motor pago)
select count(*) as autorizacoes_motor from estudio_joana.autorizacoes_motor;             -- 0 (o Motor não foi autorizado)
select count(*) as pedidos_do_canal from estudio_joana.pedidos;                          -- 1
select count(*) as acessos_ativos from estudio_joana.acessos where revogado_em is null;  -- 1 (só o Renato, em 'teste')
select tipo, count(*) from estudio_joana.eventos group by tipo order by tipo;
