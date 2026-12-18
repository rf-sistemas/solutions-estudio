-- Só para a regressão local das suítes v5.11..v5.15 (40_regressao_v511_v515.sh), nunca no HML:
-- as suítes delas criam dezenas de acionamentos do D1 em poucos minutos simulados, o que estoura o teto de 24 h de 12
-- da política do primeiro ensaio. Aqui o teto vai ao máximo permitido pela própria política (24). D2 e D3 continuam bloqueados.
update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,teto_24h}', '24') where chave = 'central_politica';
