// a bancada troca o fetch pelo fictício; a ponte precisa do verdadeiro para falar com a Edge local
globalThis.fetchReal = globalThis.fetch;
