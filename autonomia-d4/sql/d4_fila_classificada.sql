-- D4 · DEV102 (segunda missão) · Entrega 1 — PROPOSTA, NÃO APLICADA. Classificação da fila da Central, SÓ LEITURA.
-- Mesmas regras de autonomia-d4/fila/classificar.mjs (FILA-D4/2); o teste de paridade compara as duas caso a caso.
-- Aditiva: cria só objetos NOVOS (pts_hml.d4_fila_classificada e public.pts_central_fila). Não toca pts_central, central_ciclo,
-- pts_central_janela, gatilhos, políticas nem dados. Nenhuma ordem é alterada, cancelada ou reemitida; nenhuma linha é escrita.
-- Volta (H-4, as 3 funções deste arquivo): drop function public.pts_central_fila(jsonb); drop function pts_hml.d4_fila_classificada(timestamptz);
--   drop function pts_hml.d4_finalidade(text, text);   (com d4_central_seguro.sql aplicado, use sql/d4_volta.sql: as 4 funções)
begin;

-- v16 final (item 6): espaço = só ASCII [ \t\n\r\f\v], igual ao JS (classificar.mjs); antes o JS aceitava NBSP (\s Unicode) e o SQL não
create or replace function pts_hml.d4_finalidade(p_texto text, p_tipo text) returns text language sql immutable as $$
  select coalesce(substring(lower(coalesce(p_texto, '')) from '^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]'), coalesce(p_tipo, '?')) $$;

create or replace function pts_hml.d4_fila_classificada(p_agora timestamptz default now())
returns table (id bigint, codigo text, para text, tarefa text, tipo text, finalidade text, chave text, estado text,
               criada_em timestamptz, expira_em timestamptz, categoria text, motivo text, referencia text)
language sql stable security definer set search_path = pts_hml, pg_temp as $$
  with o as (
    select x.id, x.ordem_id as codigo, x.para, x.tarefa, x.tipo, x.classe, x.estado, x.criada_em, x.expira_em,
           pts_hml.d4_finalidade(x.texto, x.tipo) as fin,
           coalesce(x.para, '?') || '|' || coalesce(x.tarefa, '-') || '|' || pts_hml.d4_finalidade(x.texto, x.tipo) as chave,
           x.expira_em as vence, x.expira_em is null as legado,
           exists (select 1 from pts_hml.ordem_atividade a where a.ordem = x.id and a.fase in ('recebida','sessao_iniciada')) as recebeu
      from pts_hml.ordens x
  ), c1 as (   -- encerrada, controle, desconhecida, superada, vencida, impedida
    select o.*,
      case
        when o.tipo = 'controle' or o.classe in ('reabrir','cancelar') then 'controle'
        when o.estado in ('concluida','cancelada','recusada') then 'encerrada'
        when o.estado not in ('pendente','acionada','recebida','em_execucao','impedida') then 'desconhecida'
        when o.estado in ('pendente','acionada','impedida') and sup.codigo is not null then 'superada'
        when (o.estado = 'pendente' or (o.estado = 'acionada' and not o.recebeu)) and o.legado then 'sem_validade_legado'   -- 48 h = só PROPOSTA
        when (o.estado = 'pendente' or (o.estado = 'acionada' and not o.recebeu)) and o.vence <= p_agora then 'vencida'           -- validade OFICIAL
        when o.estado = 'impedida' then 'impedida'
      end as cat1,
      sup.codigo as sup_codigo
    from o
    left join lateral (select c.ordem_id as codigo from pts_hml.ordens c
                        where c.estado = 'concluida' and c.tipo <> 'controle' and c.id > o.id
                          and coalesce(c.para, '?') || '|' || coalesce(c.tarefa, '-') || '|' || pts_hml.d4_finalidade(c.texto, c.tipo) = o.chave
                        order by c.id desc limit 1) sup on true
  ), c2 as (   -- vivas restantes: principal (mais adiantada; empate = mais nova) e duplicadas
    select c1.*, first_value(c1.codigo) over w as principal, row_number() over w as rk
      from c1 where c1.cat1 is null
    window w as (partition by c1.chave order by case c1.estado when 'em_execucao' then 3 when 'recebida' then 2 when 'acionada' then 1 else 0 end desc, c1.id desc)
  )
  select c1.id, c1.codigo, c1.para, c1.tarefa, c1.tipo, c1.fin, c1.chave, c1.estado, c1.criada_em, c1.expira_em,
         coalesce(c1.cat1, case when c2.rk > 1 then 'duplicada' when c1.estado = 'pendente' then 'pendente_valida' else 'em_andamento' end),
         case coalesce(c1.cat1, case when c2.rk > 1 then 'duplicada' when c1.estado = 'pendente' then 'pendente_valida' else 'em_andamento' end)
           when 'superada' then 'ordem posterior da mesma chave já concluída'
           when 'vencida' then 'validade oficial vencida'
           when 'sem_validade_legado' then 'sem validade oficial; vencimento PROPOSTO (não oficial) em ' || to_char((c1.criada_em + interval '48 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
           when 'duplicada' then 'mesma chave que a principal'
           else c1.estado end,
         case when c1.cat1 = 'superada' then c1.sup_codigo when c2.rk > 1 then c2.principal end
    from c1 left join c2 on c2.id = c1.id
   order by c1.id;
$$;

-- porta de leitura para a função (service_role), no mesmo estilo de pts_central('painel'): só lê
create or replace function public.pts_central_fila(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = pts_hml, pg_temp as $$
  with f as (select * from pts_hml.d4_fila_classificada(now())
              where (p->>'agente' is null or para = p->>'agente') and (p->>'tarefa' is null or tarefa = p->>'tarefa')
                and id > (select coalesce(max(id), 0) - 2000 from pts_hml.ordens))
  select jsonb_build_object('versao', 'FILA-D4/2', 'lido_em', now(),
    'contagem', coalesce((select jsonb_object_agg(categoria, n) from (select categoria, count(*) n from f group by categoria) k), '{}'::jsonb),
    'fila_real', coalesce((select jsonb_agg(codigo order by id) from f where categoria = 'pendente_valida'), '[]'::jsonb),
    'pendentes_no_banco', (select count(*) from f where estado = 'pendente'),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('codigo', codigo, 'para', para, 'tarefa', tarefa, 'tipo', tipo, 'finalidade', finalidade,
        'estado', estado, 'categoria', categoria, 'motivo', motivo, 'referencia', referencia, 'criada_em', criada_em, 'expira_em', expira_em) order by id desc)
      from f where categoria not in ('encerrada','controle')), '[]'::jsonb),
    'aviso', 'classificação derivada, só leitura: nenhuma ordem foi alterada');
$$;

revoke all on function pts_hml.d4_fila_classificada(timestamptz) from public, anon, authenticated;
revoke all on function public.pts_central_fila(jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_fila(jsonb) to service_role;
commit;
