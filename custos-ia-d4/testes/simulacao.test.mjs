import test from "node:test";
import assert from "node:assert/strict";
import { simular } from "../simulacao/cenarios.mjs";

test("T12 simulação 1/5/10 funcionários: sem estouro, painel válido, livro íntegro, determinística", () => {
  for (const variante of ["Z_so_sonnet", "A_sem_iap", "B_iap_hipotese", "C_sem_pago"]) for (const n of [1, 5, 10]) {
    const r = simular({ funcionarios: n, variante });
    assert.deepEqual(r.estouros, [], `${variante}/${n}: limite estourado`);
    assert.deepEqual(r.painel_valido, [], `${variante}/${n}: painel inválido`);
    assert.equal(r.livro_ok, true);
    assert.equal(r.tarefas, 24 * n);
    assert.equal(r.propria + r.paga + r.impedimentos, r.tarefas);
    assert.equal(r.economia_comprovada_micro, 0, "nenhuma execução real aprovada: comprovada tem de ser zero");
    if (variante === "C_sem_pago") assert.equal(r.paga, 0, "sem autorização do Renato não há gasto pago");
    if (variante === "Z_so_sonnet") assert.ok(r.por_ia.every((g) => g.ia === "claude-sonnet-5-5"));
    if (variante === "A_sem_iap" || variante === "Z_so_sonnet") assert.equal(r.propria, 0);
  }
  const a = simular({ funcionarios: 5, variante: "B_iap_hipotese" }), b = simular({ funcionarios: 5, variante: "B_iap_hipotese" });
  assert.equal(a.painel.integridade.ultimo_hash, b.painel.integridade.ultimo_hash, "mesma semente, mesmo resultado");
});

test("T13 seleção por complexidade gasta menos que um modelo só, para as mesmas tarefas", () => {
  for (const n of [1, 5, 10]) {
    const z = simular({ funcionarios: n, variante: "Z_so_sonnet", regras: [] }), a = simular({ funcionarios: n, variante: "A_sem_iap", regras: [] });
    assert.equal(z.paga, a.paga);
    assert.ok(a.api_brl_micro < z.api_brl_micro, `${n}: seleção não economizou`);
  }
});
