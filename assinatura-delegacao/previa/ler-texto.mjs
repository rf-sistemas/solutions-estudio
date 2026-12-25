// D7 · SÓ PRÉVIA e testes: DELEGACAO-JANELA/1 → { agentes, projetos, ate }. No uso real quem lê o texto assinado é o banco.
export function lerTexto(t) {
  const l = t.split(" | "), agentes = {}; for (const x of l.slice(1, -3)) { const [a, ...r] = x.split(" "); agentes[a] = Object.fromEntries(r.map((y) => y.split("=")).map(([k, v]) => [k, +v])); }
  const p = l.at(-3).slice(9), ate = l.at(-1).slice(4); return { agentes, projetos: p === "*" ? null : p.split(","), ate: ate === "permanente" ? null : ate };
}
