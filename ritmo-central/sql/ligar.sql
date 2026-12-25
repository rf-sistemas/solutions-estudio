-- Passo 2 de 2 · LIGAR (depois de ritmo.sql, do parecer do D3 e da aprovação assinada do Renato). NÃO APLICADO.
-- Só configuração: máximo por janela do D3 de 2 para 6 (o limite que o canal já tem) e o interruptor do ritmo. Não aciona nada e não toca em janela:
-- quem libera acionamento continua sendo a próxima JANELA/2 assinada. Canal, teto de 24 h, custo, orçamento e bloqueio ficam como estão.
begin;
do $$ declare pl jsonb := pts_hml._central_politica('desenvolvedor-3'); c pts_hml.canais; begin
  perform pg_advisory_xact_lock(hashtext('central-janela'));   -- nenhuma janela abre no meio
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; ela não muda. Espere o fim ou encerre'; end if;
  if pts_hml.cfg('d1_intervalo_por_conclusao') is distinct from 'false'::jsonb then raise exception 'PARAR: ritmo.sql não instalado ou já ligado'; end if;
  if pl is null or (pl->>'bloqueado')::boolean or (pl->>'max_janela')::int <> 2 or (pl->>'teto_24h')::int < 6 then raise exception 'PARAR: política do D3 fora do esperado (desbloqueado, max_janela 2, teto 6 ou mais): %', pl; end if;
  select * into c from pts_hml.canais where agente = 'desenvolvedor-3';
  if c.limite_dia is distinct from 6 then raise exception 'PARAR: o limite do canal do D3 deveria ser 6 (está %)', c.limite_dia; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname = 'd3_despertar_guarda' and tgenabled = 'O') then raise exception 'PARAR: falta a guarda do piloto (d3_despertar_guarda)'; end if;
end $$;
update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,max_janela}', '6') where chave = 'central_politica';
update pts_hml.config set valor = 'true'::jsonb where chave = 'd1_intervalo_por_conclusao';
commit;
