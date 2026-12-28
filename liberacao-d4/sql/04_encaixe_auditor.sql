-- PORTAS/2 · D4 · R-PTS-09 por sistema: quem executa e quem audita são campos da liberação, nas duas ordens (D1/D3 ou D3/D1). Precisa de 01_liberacao.sql.
-- O D3 NÃO sai da lista de auditores: em teste, sol e iap ele continua só auditor. Muda apenas onde a liberação o nomeia executor; ali quem audita é o auditor da liberação.
-- Base conferida por md5 (HML, 28/12): criar_tarefa 59012d53…, registrar_evento 5b21bb54…. Base diferente = PARA.
create or replace function pg_temp.trocar(f regprocedure, base text, pares text[]) returns void language plpgsql as $t$
declare d text := pg_get_functiondef(f); k int; i int := 1; h text := (select md5(prosrc) from pg_proc where oid = f);
begin
  if h <> base then raise exception 'PARAR: % não é a base conferida (md5 %)', f, h; end if;
  insert into pts_hml.d4_portas_original (funcao, md5_antes, md5_depois, definicao) values (f::text, h, '', d);
  while i < array_length(pares, 1) loop
    k := (length(d) - length(replace(d, pares[i], ''))) / length(pares[i]);
    if k <> 1 then raise exception 'PARAR: em % o trecho %… casou % vez(es), esperado 1', f, left(pares[i], 60), k; end if;
    d := replace(d, pares[i], pares[i + 1]); i := i + 2; end loop;
  execute d; update pts_hml.d4_portas_original set md5_depois = (select md5(prosrc) from pg_proc where oid = f) where funcao = f::text;
end $t$;
select pg_temp.trocar('pts_hml.criar_tarefa(text,text,jsonb,text)', '59012d53b397a7f95d9212d717350031', array[
  $a$if pts_hml.e_auditor(v_exec) or$a$, $b$if pts_hml.d4_r09_recusa(v_exec, v_proj) or$b$]);
select pg_temp.trocar('pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)'::regprocedure, '5b21bb54d9187d46e85faf6c257616b5', array[
  $a$auditor := pts_hml.e_auditor(p_por);$a$, $b$auditor := pts_hml.d4_auditor_da_tarefa(p_por, p_tarefa);
  if not humano and pts_hml.d4_tarefa_antiga(p_tarefa) then return jsonb_build_object('status',403,'erro','tarefa anterior à liberação do sistema: só o Renato encerra'); end if;   -- PORTAS/2$b$]);
