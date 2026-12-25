-- Liga. Na 1ª vez, vale para mensagens das últimas 24 h em diante (o alcance que o v0.2 já tinha). Religar mantém o início anterior.
select public.prova_eventos_canal('ligar');
-- Desligar na hora (o v0.2 volta a avisar como hoje; nada se perde da caixa):  select public.prova_eventos_canal('desligar');
