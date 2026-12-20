/* Dados 100% fictícios da versão integrada (Demanda nº 20, 2ª missão): Renato + 10 funcionários, cada um num projeto diferente. */
(function (raiz) {
  "use strict";
  const P = [
    ["agenda", "AG", "AGD", "Agenda Clínica Demo", "#2f6bff"], ["estoque", "ES", "EST", "Estoque Loja Demo", "#11894b"],
    ["frete", "FR", "FRT", "Portal de Fretes Demo", "#b26b00"], ["ponto", "PT", "PTO", "Ponto e RH Demo", "#7a3cc4"],
    ["escola", "EC", "ESC", "Secretaria Escolar Demo", "#0f8a8a"], ["oficina", "OF", "OFC", "Oficina Mecânica Demo", "#c62828"],
    ["condo", "CO", "CND", "Condomínio Demo", "#5a6b8c"], ["padaria", "PD", "PAD", "Padaria Pedidos Demo", "#e8590c"],
    ["frota", "FT", "FRO", "Frota e Manutenção Demo", "#0d4bd1"], ["eventos", "EV", "EVT", "Ingressos e Eventos Demo", "#8a2be2"],
  ];
  const N = [["Ana Exemplo", "AE"], ["Bruno Fictício", "BF"], ["Carla Demonstração", "CD"], ["Diego Modelo", "DM"], ["Elisa Protótipo", "EP"],
    ["Fábio Amostra", "FA"], ["Gabi Simulada", "GS"], ["Hugo Teste", "HT"], ["Íris Ensaio", "IE"], ["João Simulação", "JS"]];
  const usuarios = [{ id: "renato", nome: "Renato (dono)", sigla: "RC", cargo: "Dono · assina ordens e aprovações", ativo: true },
    ...N.map(([nome, sigla], i) => ({ id: "func" + String(i + 1).padStart(2, "0"), nome, sigla, cargo: "Analista do projeto " + P[i][3], ativo: true }))];
  const projetos = P.map(([id, sigla, codigo, nome, cor]) => ({ id, sigla, codigo, nome, cor, sub: "sistema fictício", teto_acionamentos: 12 }));
  const permissoes = [...P.map(([id]) => ({ usuario: "renato", projeto: id, papel: "dono" })),
    ...P.map(([id], i) => ({ usuario: usuarios[i + 1].id, projeto: id, papel: "desenvolvimento" }))];
  const agentes = [
    { id: "dev1-claude", nome: "Desenvolvedor 1", executor: true, projetos: P.map((p) => p[0]) },
    { id: "dev-b", nome: "Executor B (futuro)", executor: true, projetos: P.slice(5).map((p) => p[0]) },
    { id: "desenvolvedor-3", nome: "Desenvolvedor 3 (auditoria)", executor: false, projetos: P.map((p) => p[0]) },
  ];
  const fnv = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const commitFicticio = (txt) => [0, 1, 2, 3, 4].map((r) => fnv(r + ":" + txt)).join("");
  const SEMENTE = { usuarios, projetos, permissoes, agentes, relogio: "2026-12-21T08:00:00-03:00" };
  const API = { SEMENTE, commitFicticio };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.Dados10 = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
