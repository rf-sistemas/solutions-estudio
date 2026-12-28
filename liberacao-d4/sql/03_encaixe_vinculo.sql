-- PORTAS/2 · D4 · encaixe da liberação no vínculo do canal (estudio_joana, op vincular). Sem liberação: mesma recusa 409 de antes. Precisa de 01_liberacao.sql.
-- Base conferida por md5 (HML, 28/12): estudio_joana 08088038…. Base diferente = PARA.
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
select pg_temp.trocar('public.estudio_joana(text,jsonb)', '08088038ec3607a8a6f24271be60aa8b', array[
  $a$    if pj.projeto is distinct from pd.projeto then return jsonb_build_object('status', 409, 'erro', 'a tarefa é de outro projeto'); end if;$a$,
  $b$    if pj.projeto is distinct from pd.projeto and not pts_hml.d4_vinculo_missao(pd.protocolo, pj.id) then return jsonb_build_object('status', 409, 'erro', 'a tarefa é de outro projeto'); end if;   -- PORTAS/2: só a tarefa que nasceu da missão desta conversa$b$]);
