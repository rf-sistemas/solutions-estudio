-- PORTAS/2 · D4 · encaixe da liberação na criação de tarefa (P-1 e P-2 do parecer D3). Sem liberação: mesmas respostas de antes. Precisa de 01_liberacao.sql.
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
  'declare v_id text; env jsonb; r jsonb;', 'declare v_id text; env jsonb; r jsonb; lib jsonb;',
  $a$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude'];$a$, $b$exec_ok text[] := pts_hml.d4_executores(p->>'projeto');$b$,
  $a$    if coalesce(p->>'projeto','teste') not in ('teste','sol','iap') then return jsonb_build_object('erro','na homologação a Joana distribui só nos projetos teste, sol e iap'); end if;$a$,
  $b$    if not coalesce(p->>'projeto','teste') = any(pts_hml.d4_projetos()) then
      return jsonb_build_object('erro','na homologação a Joana distribui só nos projetos '||regexp_replace(array_to_string(pts_hml.d4_projetos(),', '),', ([^,]+)$',' e \1')); end if;
    lib := pts_hml.d4_tarefa_avaliar('solutions-estudio', coalesce(p->>'projeto','teste'), p->>'executor', p->>'descricao');   -- P-1: em sistema liberado, só etapa de missão ativa e quem a liberação diz
    if lib ? 'motivo' then return jsonb_build_object('erro', lib->>'motivo'); end if;$b$,
  $a$left(coalesce(p->>'descricao',''),8000)$a$, $b$pts_hml.d4_descricao(p->>'descricao', lib)$b$,
  $a$'codigo',case coalesce(p->>'projeto','teste') when 'sol' then 'SOL' when 'iap' then 'IAP' else 'TST' end,'ambiente','homologacao','dados_sensiveis',false)$a$,
  $b$'codigo',coalesce(lib#>>'{liberacao,codigo}', case coalesce(p->>'projeto','teste') when 'sol' then 'SOL' when 'iap' then 'IAP' else 'TST' end),'ambiente','homologacao',
        'dados_sensiveis',coalesce(lib#>>'{liberacao,dados}' = 'reais', false))$b$,
  $a$tt.projeto in ('teste','sol','iap')$a$, $b$(tt.projeto in ('teste','sol','iap') or exists (select 1 from pts_hml.liberacao_tarefas lt where lt.tarefa = tt.id))$b$]);
-- repositório: o da liberação (R-4), também enquanto houver tarefa em curso depois de revogada. Os três projetos antigos não mudam
select pg_temp.trocar('pts_hml.d4_repos_do_projeto(text)', '4cd102e747356fa5bbd158280495ff47', array[
  $a$ IMMUTABLE
$a$, $b$ STABLE SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
$b$,
  $a$    else array[]::text[] end$a$, $b$    else coalesce((select array_agg(distinct l.repositorio order by l.repositorio) from pts_hml.liberacoes l where l.projeto = p_projeto and (l.revogado_em is null and l.expira_em > now()
      or exists (select 1 from pts_hml.liberacao_tarefas x join pts_hml.tarefas t on t.id = x.tarefa where x.liberacao = l.id and t.estado not in ('publicada', 'rejeitada', 'cancelada')))), '{}') end$b$]);
