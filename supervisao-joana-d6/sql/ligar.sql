-- D6 · supervisão: LIGAR. Só com autorização do Renato e com a função nova já publicada. Escolha o modo na MESMA sessão:
--   set supervisao.modo = 'observar';   só registra o que faria; não emite, não avisa, não chama a função. Desliga o contorno do D4, que depende da supervisão agindo
--   set supervisao.modo = 'agir';       recupera, investiga e avisa
begin;
set local lock_timeout = '5s';
do $l$ declare m text := current_setting('supervisao.modo', true); begin
  if to_regprocedure('public.joana_supervisao(text,jsonb)') is null then raise exception 'PARAR: instalar supervisao.sql antes'; end if;
  if m is null or m not in ('observar', 'agir') then raise exception 'PARAR: diga o modo (set supervisao.modo = ''observar'' ou ''agir'')'; end if;
  if not joana_memoria._ret_ligado() then raise exception 'PARAR: o retorno nativo está desligado'; end if;
  update joana_memoria.config set valor = to_jsonb(m), por = 'd6-supervisao', em = clock_timestamp() where chave = 'supervisao';
  if m = 'observar' then update joana_memoria.config set valor = 'false', em = clock_timestamp() where chave = 'missao_contorno' and valor = 'true'; end if;
  perform cron.schedule('joana-supervisao', '*/2 * * * *', 'select joana_memoria.supervisao_rodada()');
end $l$;
commit;
select joana_memoria._sup_modo() as modo;
