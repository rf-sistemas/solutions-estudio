-- OD 016 · ORD-20261214-NV7UMT7B · procedimento MANUAL do Renato para efetivar uma proposta da Joana (mcp_propostas)
-- e incorporá-la às regras vigentes (public.regras). NÃO é migração: não cria função, tabela, permissão nem gatilho.
--
-- Por que existe: a Joana propõe regras pela ferramenta propor_regra (supabase/functions/mcp-estudio/index.ts), que grava em
-- public.mcp_propostas com status 'pendente'. Não há tela nem RPC para aprovar: o operador logado só LÊ (supabase/mcp_joana.sql,
-- política ler_operador) e a Joana não tem ferramenta de decisão. Logo, a decisão é do Renato, executando este roteiro.
--
-- Como usar (só o Renato, no SQL Editor do projeto solutions-estudio, homologação):
--   1. Rode o PASSO 1 sozinho e leia a proposta (título, texto, escopo, projeto). Se não concordar, PARE (nada foi gravado).
--   2. Para aprovar, rode o PASSO 2 inteiro (uma transação). Ele recusa, sem gravar nada, se a proposta não existir,
--      não estiver 'pendente', não for do tipo 'regra', estiver sem título/texto ou for de escopo 'projeto' sem projeto.
--      Para outra proposta, troque o número 3 nas DUAS linhas marcadas "<- número da proposta".
--   3. Rode o PASSO 3 para conferir: proposta 'aprovado' com resultado "regra #N" e a regra N 'vigente'.
--   (Opcional) Para rejeitar em vez de aprovar, use o PASSO 2-B.

-- ===================== PASSO 1 · ler (não grava nada) =====================
select id, criado_em, tipo, projeto, status, resumo,
       dados->>'titulo' as titulo, dados->>'texto' as texto, dados->>'escopo' as escopo, dados->>'motivo' as motivo
  from public.mcp_propostas where id = 3;   -- <- número da proposta

-- ===================== PASSO 2 · aprovar e incorporar (uma transação) =====================
begin;
do $$
declare
  v_id constant bigint := 3;   -- <- número da proposta
  p public.mcp_propostas%rowtype; v_escopo text; v_projeto text; v_titulo text; v_texto text; v_regra bigint;
begin
  select * into p from public.mcp_propostas where id = v_id for update;
  if not found then raise exception 'proposta % não existe', v_id; end if;
  if p.status <> 'pendente' then raise exception 'proposta % já está %; nada foi alterado', v_id, p.status; end if;
  if p.tipo <> 'regra' then raise exception 'proposta % é do tipo %, não regra; este roteiro só efetiva regras', v_id, p.tipo; end if;
  v_titulo := nullif(btrim(p.dados->>'titulo'), '');
  v_texto := nullif(btrim(p.dados->>'texto'), '');
  v_escopo := coalesce(nullif(p.dados->>'escopo', ''), 'ecossistema');
  v_projeto := coalesce(nullif(p.dados->>'projeto', ''), p.projeto);
  if v_titulo is null or v_texto is null then raise exception 'proposta % sem título ou texto', v_id; end if;
  if v_escopo not in ('ecossistema', 'projeto') then raise exception 'escopo inválido: %', v_escopo; end if;
  if v_escopo = 'projeto' and v_projeto is null then raise exception 'proposta % é de projeto mas não diz qual', v_id; end if;
  if v_escopo = 'ecossistema' then v_projeto := null; end if;
  insert into public.regras (escopo, projeto, titulo, texto, status, origem)
    values (v_escopo, v_projeto, v_titulo, v_texto, 'vigente', 'joana · proposta #' || v_id || ' aprovada pelo renato')
    returning id into v_regra;
  update public.mcp_propostas set status = 'aprovado', decidido_em = now(),
         resultado = 'aprovada pelo Renato · regra #' || v_regra || ' vigente'
   where id = v_id;
  raise notice 'proposta % aprovada · regra #% vigente', v_id, v_regra;
end $$;
commit;

-- ===================== PASSO 2-B · rejeitar (opcional, em vez do PASSO 2) =====================
-- update public.mcp_propostas set status = 'rejeitado', decidido_em = now(), resultado = 'rejeitada pelo Renato'
--  where id = 3 and status = 'pendente';   -- <- número da proposta

-- ===================== PASSO 3 · conferir =====================
select p.id, p.status, p.decidido_em, p.resultado, r.id as regra, r.status as regra_status, r.escopo, r.projeto, r.titulo
  from public.mcp_propostas p
  left join public.regras r on r.origem = 'joana · proposta #' || p.id || ' aprovada pelo renato'
 where p.id = 3;   -- <- número da proposta
