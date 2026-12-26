// D7 · SÓ PRÉVIA e testes: DELEGACAO-JANELA/1 → { agentes, projetos, ate }; CAPACIDADE-JANELA/1 → { nivel, agentes }. No uso real quem lê o texto assinado é o banco.
export function lerTexto(t) {
  const l = t.split(" | "), cap = /^CAPACIDADE-JANELA\/1 nivel=(\d+)$/.exec(l[0]), agentes = {}; for (const x of l.slice(1, cap ? -1 : -3)) { const [a, ...r] = x.split(" "); agentes[a] = Object.fromEntries(r.map((y) => y.split("=")).map(([k, v]) => [k, +v])); }
  if (cap) return { nivel: Number(cap[1]), agentes };
  const p = l.at(-3).slice(9), ate = l.at(-1).slice(4); return { agentes, projetos: p === "*" ? null : p.split(","), ate: ate === "permanente" ? null : ate };
}
