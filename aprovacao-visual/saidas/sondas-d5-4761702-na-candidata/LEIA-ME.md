# Sondas do próprio D5 (parecer 4761702) rodadas contra a candidata do D6

Comando: `D6E7=<cópia da v14 @3525978 + sol-v14-correcoes.patch> V14=<mesma cópia> D4=<be0b5be> D8=<d65ff96> bash rodar-d5-e7.sh`
(arquivos do D5 sem nenhuma mudança; os nomes "sobre-v14" são do script do D5 — aqui a v14 já tem o patch da candidata).

Testes do D5 marcados "(achado)" que agora FALHAM = achado corrigido: Q-01, Q-02, Q-03, Q-04, Q-07, Q-08, Q-10, F-01, A06b, A07, A10 (I-5),
A14, C05, X-04. Falhas por fixture (arquivo sintético que não é áudio/imagem válido, agora preservado com 422): A01, A05, A12, X-03, Q-05.
X-02 falha porque o login de teste do D5 não está em `data-revisores` (C-1 funcionando). F-04 passa porque os áudios falsos agora são
recusados; a medida com áudio real é a K02 de `teste/correcoes-4761702-e2e.mjs`. Explicação completa: `CORRECOES-4761702.md` §2.
