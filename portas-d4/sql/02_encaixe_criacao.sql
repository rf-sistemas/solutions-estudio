-- PORTAS/1 · D4 · encaixe das portas 3 e 4 na criação de tarefa. Fechadas: mesmas respostas de antes. Precisa de 01_d4_pode.sql.
-- Base conferida por md5 (HML, 28/12): pts_hml_joana 834ce2db…, d4_repos_do_projeto 4cd102e7…. Base diferente = PARA.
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
select pg_temp.trocar('public.pts_hml_joana(text,jsonb)', '834ce2db1da57de5ea13bf2d4249a8ee', array[
  $a$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude'];$a$, $b$exec_ok text[] := pts_hml.d4_executores();   -- PORTAS/1 · porta 3$b$,
  $a$    if coalesce(p->>'projeto','teste') not in ('teste','sol','iap') then return jsonb_build_object('erro','na homologação a Joana distribui só nos projetos teste, sol e iap'); end if;$a$,
  $b$    if not coalesce(p->>'projeto','teste') = any(pts_hml.d4_projetos()) then   -- PORTAS/1 · porta 4
      return jsonb_build_object('erro','na homologação a Joana distribui só nos projetos '||regexp_replace(array_to_string(pts_hml.d4_projetos(),', '),', ([^,]+)$',' e \1')); end if;$b$,
  $a$when 'iap' then 'IAP' else 'TST' end$a$, $b$when 'iap' then 'IAP' when 'mr' then 'CPE' else 'TST' end$b$,
  $a$tt.projeto in ('teste','sol','iap')$a$, $b$tt.projeto = any(pts_hml.d4_projetos())$b$]);
-- o repositório do mr. Sozinho não abre nada: projetos_hml e d4_portas continuam sem o mr
select pg_temp.trocar('pts_hml.d4_repos_do_projeto(text)', '4cd102e747356fa5bbd158280495ff47', array[
  $a$    else array[]::text[] end$a$, $b$    when 'mr' then array['rf-sistemas/contas-por-empresa']
    else array[]::text[] end$b$]);
