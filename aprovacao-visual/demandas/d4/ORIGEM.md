# Cópia SEM MUDANÇA do adaptador do canal do D4

`canal-joana-d4.mjs` = `joana-estudio-d4/adaptador/canal-joana-d4.mjs` do ramo `claude/d4-joana-estudio-maestro` @`4040970`
(v5, etapa 8: INT-1 por bytes, uma conversa por demanda). SHA-256 do arquivo: `b7f6801252570508914f41c1dbc991e945831d6007c39ad39aa86d473849209a`.
A cópia anterior era a v4 @`9835cf8` (`aa48e850…`).

Por que uma cópia: a prévia e a simulação rodam sem o ramo do D4 e precisam do adaptador de verdade, não de um imitador.
Nada foi alterado: o teste `teste/demandas.test.mjs` confere o SHA-256 acima e, se o ramo do D4 estiver no clone, compara byte a byte
com `git show 4040970:…`. O D6 nunca edita este arquivo; versão nova do D4 = nova cópia, com novo hash.
Com o D4 real (`data-conexao="real"`), a página usa o cliente do D4 (`nucleo/cliente-estudio.mjs`) da própria SOL; o laboratório
`teste/demandas-lab-d4.test.mjs` roda com o código do D4 lido por `git show 4040970`, sem cópia.
