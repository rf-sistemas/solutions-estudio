-- OD 015 (A-01): abre, por 30 minutos, a janela da PRIMEIRA instalação da cadeia de provas. Só o dono do banco roda (SQL de administrador).
-- Uso: só num ambiente novo ou depois de uma restauração, IMEDIATAMENTE antes de o Renato tomar a primeira decisão no painel.
-- A janela se fecha sozinha quando a cadeia é instalada ou quando vence. Num ambiente com a cadeia já instalada, não tem efeito.
insert into pts_hml.config values ('ancora_janela_instalacao', to_jsonb(now() + interval '30 minutes'))
on conflict (chave) do update set valor = excluded.valor;
select 'janela aberta até ' || (now() + interval '30 minutes')::text as aviso, exists (select 1 from pts_hml.ancora_estado) as cadeia_ja_instalada;
