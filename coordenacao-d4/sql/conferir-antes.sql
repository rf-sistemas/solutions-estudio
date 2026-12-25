-- D4 · conferência ANTES de aplicar a coordenação, SÓ LEITURA (F-1 do parecer D3 0f007b9). Toda linha tem de vir com ok = true, ou com o motivo decidido.
-- Rodar também autonomia-d4/sql/d4_s20_conferir_antes.sql (ordens repetidas e projetos fora da lista).
select * from (values
  (1, 'registro e Central (pts_hml, pts_central)', to_regprocedure('public.pts_central(text,jsonb)') is not null, 'aplique a cadeia de supabase/ORDEM.txt'),
  (2, 'JANELA/2', to_regprocedure('public.pts_central_janela(text,jsonb)') is not null, 'aplique supabase/pts_hml_janela2_g1eb1t.sql'),
  (3, 'Central do D4 (pts_central_d4)', to_regprocedure('public.pts_central_d4(text,jsonb)') is not null, 'entra nos quatro primeiros passos'),
  (4, 'tarefas da Joana (pts_hml_joana)', to_regprocedure('public.pts_hml_joana(text,jsonb)') is not null, 'aplique supabase/pts_hml_joana_v2.sql'),
  (5, 'canal do Estúdio', to_regclass('estudio_joana.pedidos') is not null, 'aplique joana-estudio-d4/sql/d4_joana_estudio.sql (v5.5)'),
  (6, 'canal do Estúdio com caixa de recebimento (v5.2 em diante)', to_regclass('estudio_joana.recebimento') is not null, 'aplique joana-estudio-d4/sql/d4_joana_estudio.sql (v5.5)'),
  (7, 'canal direto Ed25519 do D3', to_regprocedure('pts_hml.d3_chave_ativa(text)') is not null, 'do D1: sem ele a auditoria espera'),
  (8, 'trava da Joana integral (joana_memoria.chamadas)', to_regclass('joana_memoria.chamadas') is not null, 'do D1: sem ela só o MCP da Joana propõe'),
  (9, 'nenhuma guarda de uma volta anterior', to_regclass('d4_guarda.d4_co_propostas') is null, 'há guarda: d4_coordenacao.sql a devolve sozinho; não apague'),
  (10, 'coordenação ainda não aplicada', to_regclass('pts_hml.d4_co_propostas') is null, 'já aplicada: reaplicar é aceito'),
  (11, 'coordenação desligada', coalesce((select valor->>'ligado' from pts_hml.config where chave = 'd4_coordenacao'), 'false') <> 'true', 'desligue antes: config.d4_coordenacao'),
  (12, 'passos 1 a 4 (S20) ainda por aplicar', to_regprocedure('pts_hml.d4_ordem_unica()') is null, 'S20 já aplicado (HML desde 24/12): comece no passo 5; com o ritmo do D1 instalado, repetir o passo 2 é recusado'),
  (13, 'acionamento e coordenação da mesma geração (ou ainda não instalados)', to_regprocedure('public.pts_d4_acionamento(text,jsonb)') is null and to_regprocedure('public.pts_d4_coordenacao(text,jsonb)') is null
     or to_regprocedure('pts_hml.d4_ac_credencial(text)') is not null and not exists (select 1 from pg_proc where prosrc not like '%d4_ac_credencial(%' and oid in (to_regprocedure('public.pts_d4_acionamento(text,jsonb)'),
          to_regprocedure('pts_hml.d4_ac_bloqueio(text,text,text,boolean)'), to_regprocedure('pts_hml.d4_co_bloqueio(text,text,text,boolean)')))
        and to_regprocedure('public.pts_d4_acionamento(text,jsonb)') is not null, 'versões misturadas: volte a coordenação e o acionamento e instale os dois do mesmo commit')
) v(n, conferencia, ok, se_nao) order by n;
