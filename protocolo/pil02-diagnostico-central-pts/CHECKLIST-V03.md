# Checklist de verificação do despertar v0.3 (e085645) — sem ativar

Nada aqui aplica, implanta ou liga a v0.3.

**Já conferido nesta sessão**
- [x] `sha256sum -c SHA256SUMS` em `protocolo/despertar-joana/`: 11 de 11 arquivos.
- [x] O SQL da v0.3 aplica sobre o contrato `0011b75` + eventos v0.2 (`3ff0307`) num banco descartável.

**Para o D3, em laboratório**
- [ ] `bash protocolo/despertar-joana/testes/rodar.sh` dá 14/14 e a volta sai idêntica. Precisa de `deno`, que não há no ambiente da rotina; não foi repetido aqui.
- [ ] `bash protocolo/despertar-joana/testes/mutacoes.sh` dá 7/7.
- [ ] Decidir o achado K04: `divergencia` acusa ordem `informar` concluída.
- [ ] Erro no gatilho não derruba a gravação da fase na Central.

**Antes de o Renato decidir ativar, só com consultas no HML**
- [ ] A v0.3 ainda não está lá: `select count(*) from pg_trigger where tgname = 'despertar_joana'` dá 0.
- [ ] O ciclo ainda é o da v0.2: `select md5(pg_get_functiondef('public.prova_eventos_ciclo()'::regprocedure))` dá `cabcc60c8753a31effb8576f5500439e`.
- [ ] A porta ainda é a da v0.2: `select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))` dá `5048a74e5c8f7f0034cf720d40f65189`.
- [ ] O arquivo de volta está à mão, e quem vai aplicá-lo está definido.

Atenção: aplicar o SQL já liga o despertar. A chave `despertar_joana` vale como ligada quando não existe; para aplicar desligado, gravar `false` nela antes.
