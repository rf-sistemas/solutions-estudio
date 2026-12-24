-- Conferência ANTES de instalar. SÓ LEITURA: um SELECT, sem função nova. Toda linha tem de vir com ok = true; se alguma vier false, não instalar.
-- Exceção: a linha do agente automático não impede instalar; pede decisão antes de gravar a primeira tarefa (LEIA-ME, "Efeito").
-- Os md5 são os do contrato 0011b75, onde os testes rodaram: diferença quer dizer que o HML tem outra versão daquela função e o delta precisa ser testado contra ela.
with f(nome, md5_lab) as (values
  ('pts_hml._fase_hash()', 'a18888a319d1c96f3c650b725e440308'),
  ('pts_hml._gravar(text,text,jsonb,text,text,timestamptz,text)', 'd2740a0b3a419c9ed0997adc67a35ef7'),
  ('pts_hml._selo_ordem(pts_hml.ordens)', 'afd1e7cd677362a556dd4481f9e68c69'),
  ('pts_hml.caixa_substitui()', '92698570639b272ebbc6c839de963d0e'),
  ('pts_hml.conferir_cadeia(text)', '61cd5ef5ae1603c10bf3ee983e291f2f'),
  ('pts_hml.evento_coerente()', '883bc588cb72993b8377fea0c8218412'),
  ('pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)', '5b21bb54d9187d46e85faf6c257616b5'),
  ('pts_hml.tarefa_protegida()', '8613b90c0be36743fbac4e014e2dd5a6')
)
select 'função igual à do laboratório: ' || f.nome as item, coalesce(md5(p.prosrc) = f.md5_lab, false) as ok, coalesce(md5(p.prosrc), 'ausente') as lido from f left join pg_proc p on p.oid = to_regprocedure(f.nome)
union all select 'ainda não existe: ' || n, to_regprocedure(n) is null, coalesce(to_regprocedure(n)::text, 'ausente') from unnest(array['pts_hml.c8_conciliar(text,boolean,boolean)', 'pts_hml.d1_fato_estado(text,text)', 'pts_hml.diagnostico_central_pts(timestamptz,text)']) n
union all select 'chave c8_estados_central ausente', not exists (select 1 from pts_hml.config where chave = 'c8_estados_central'), coalesce((select valor::text from pts_hml.config where chave = 'c8_estados_central'), 'ausente')
union all select 'agente que o motor acionaria sozinho (se houver, a conciliação recusa sem p_acorda_revisor): ' || a.id, not (a.ativo and a.modo <> 'manual'), a.modo || case when a.ativo then ', ativo' else ', inativo' end
  from pts_hml.agentes a where a.id in ('revisor-auto', pts_hml.cfg('agente_auditoria') #>> '{}')
order by 1;
