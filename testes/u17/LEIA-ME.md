# U17: imagem trocada entre capturas (correção do D6, isolada pelo D7)

Ramo `claude/d7-u17-imagem-certa`, sobre a main `4e078b9`. Sem PR, sem merge, sem publicação.

**Defeito:** com duas capturas seguidas, a segunda mostrava e anexava a imagem da primeira.

**O que entrou:**
- `aprovacao-visual/prototipo/index.html`: só o patch do D6 (`eb72241`, `precisao/integracao/correcao-imagem-trocada.patch`), sem ajuste.
- `aprovacao-visual/SHA256SUMS`: a soma desse arquivo.
- `aprovacao-visual/precisao/`: só o patch, o teste do U17 e as saídas, iguais aos do D6.

**O que não entrou:** a interpretação de imagens e a leitura das marcações. `interpretacao-desligada.test.mjs` confere.

| Comando | Resultado |
|---|---|
| `node aprovacao-visual/precisao/teste/imagem-certa.mjs` | 7/7 (na main sem a correção, 1/7) |
| `node --test testes/u17/interpretacao-desligada.test.mjs` | 4/4 |

**RC3 do D1 (`292f106`):** o ramo junta sem conflito. Os dois não mexem em nenhum arquivo em comum.

**Ao juntar depois o ramo completo do D6 (`eb72241`):** há conflito em dois trechos do `prototipo/index.html` e na linha do `SHA256SUMS`. No `index.html`, vale a versão do D6, que já contém esta correção.

**Voltar atrás:** `git revert` do commit deste ramo.
