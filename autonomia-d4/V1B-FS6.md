# V-1b integrada: o FS-6 fechado na origem (D4 · Demanda nº 20 · 21/12/2026)

Ramo `claude/d4-v1b-fs6`, criado a partir da v16 do D4 (`1e0fdff`). O ramo `claude/d4-autonomia-maestro` (1e0fdff) não foi alterado.
Nada foi implantado.

## O que entrou

| Arquivo | Mudança |
|---|---|
| `coordenacao/proximo-passo.mjs` | O diff do D1 aplicado **literalmente** com `git apply` (`040253f:protocolo/maestro/ciclo/PROPOSTA-D4-V1b.diff`, 7 linhas). Quando recebe `opc.conferirConclusao`, a entrega passa por E-2..E-7 do padrão ENTREGA; fora do padrão, o passo vira `entrega-fora-do-padrao` (`pedir_decisao`). Sem a opção, nada muda. |
| `coordenacao/laco.mjs` | O laço repassa `conferirConclusao`, `escopo` e `pontas` ao `proximoPasso`. |
| `mcp/central-fila.ts` | `central_proximo_passo` aceita `padraoEntrega: { conferirConclusao, escopo(), pontas()? }`. Se o escopo não estiver disponível, falha fechado (E-4). |

O D4 **não copia** o `entrega.mjs` do D1, para não duplicar trabalho dele. A implantação injeta o original, fixado em `040253f`, mais o
`escopo.json` do Registro (D7). Quem liga a V-1b é quem monta o laço e o MCP. Para fechar o FS-6, o padrão ENTREGA precisa estar ligado
nos dois.

## Provas (`testes/v1b.test.mjs`, 7 testes)

- **V1B-0:** as 7 linhas do D1 estão no arquivo, inteiras e na ordem.
- **V1B-1:** sem a injeção, o comportamento é o da v16 auditada.
- **V1B-2:** cada regra (E-2, E-3, E-4 de cliente e de classe auditoria, E-5, E-6) vira decisão com o motivo; a entrega boa segue com o
  texto V-2. Sem escopo, falha fechada.
- **V1B-3:** E-7 com evidência do git (ponta do ramo).
- **V1B-4:** no laço, a entrega fora do padrão vai ao humano e nada é emitido. Contraprova: sem a injeção, o auditar é emitido.
- **V1B-5:** no MCP `central_proximo_passo`, com e sem a injeção, e com o escopo indisponível.
- **V1B-6 (FS-6):** usa o gerador do D3 (solutions-tests `4dc818d`, mesma semente, 400 casos).
  - O padrão de `040253f` recusa 391 casos.
  - Sem a V-1b, 58 desses avançavam ao D3. Com a V-1b, **0**.
  - O que o padrão aceita anda igual nos dois casos.

**Bateria do D4:** `bash autonomia-d4/testes/rodar.sh` termina sem falha: 104 ✔, 0 ✖. Ver `evidencias/saida-rodar-v1b-fs6.txt`.

**Mutações:** 33 de 33 mortas, 6 delas da V-1b (inclusive desligar o repasse no laço e no MCP), e o controle ficou vivo.
