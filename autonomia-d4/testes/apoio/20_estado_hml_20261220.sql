-- Estado do HML conferido pela Joana em 20/12/2026 11h57 (Bahia), reproduzido SÓ no banco descartável (o repositório estava atrasado):
-- d3-hml ativo, validade 31/12/2026 23h59 Bahia; canal do D3 = claude_code_api, ativo = false; d3_direto.ativo = true;
-- política do D3 bloqueado = true (intencional, nota 385) — vem da JANELA/2 e NÃO é mexida em nenhum teste.
update pts_hml.emissores set ativo = true, expira_em = '2026-12-31 23:59:00-03' where id = 'd3-hml';
update pts_hml.canais set tipo = 'claude_code_api', ativo = false where agente = 'desenvolvedor-3';
insert into pts_hml.config (chave, valor) values ('d3_direto', '{"ativo": true, "so_ed25519": false}'::jsonb) on conflict (chave) do update set valor = excluded.valor;
do $$ begin if not (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean then raise exception 'fixture: D3 deveria estar bloqueado'; end if; end $$;
