# Cópia SEM MUDANÇA do adaptador do canal do D4

`canal-joana-d4.mjs` = `joana-estudio-d4/adaptador/canal-joana-d4.mjs` do ramo `claude/d4-joana-estudio-maestro` @`9835cf8`
(v4, “segurança final do canal”). SHA-256 do arquivo: `aa48e85059bd97491293324fdd938322eeda97e3cf002677ae31b38a0ee3675f`.

Por que uma cópia: o protótipo da etapa 8 roda sozinho (sem o ramo do D4) e precisa do adaptador de verdade, não de um imitador.
Nada foi alterado: o teste `teste/demandas.test.mjs` confere o SHA-256 acima e, se o ramo do D4 estiver no clone, compara byte a byte
com `git show 9835cf8:…`. O D6 nunca edita este arquivo; versão nova do D4 = nova cópia, com novo hash.
O lado servidor é simulado em `simulacao/servidor-d4-simulado.js` (mesma forma do `criarCliente` de `nucleo/cliente-estudio.mjs`).
