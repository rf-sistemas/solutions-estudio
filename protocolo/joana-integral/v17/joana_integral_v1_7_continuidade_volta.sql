-- Volta da v1.7 → v1.6. Mantém tudo o que foi GRAVADO (itens, lotes, decisões: nada se apaga); tira as portas novas e devolve o painel da v1.6.
begin;
drop function if exists public.joana_memoria_renato(text, jsonb);
drop function if exists public.joana_memoria_mcp(text, jsonb);
drop function if exists joana_memoria.sincronizar_decisoes();
delete from joana_memoria.config where chave in ('modelo_profundo', 'esforco_profundo') and por = 'v1.7';
-- os preços acrescentados ficam (são só referência; sem modelo profundo ninguém os usa)
commit;
-- em seguida: reaplicar protocolo/joana-integral/v16/joana_integral_v1_6_painel.sql (devolve o painel da v1.6)
