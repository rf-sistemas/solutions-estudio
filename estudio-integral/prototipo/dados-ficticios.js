/* Dados 100% fictícios do protótipo (Demanda nº 20). Nenhum nome, e-mail, projeto ou commit real. */
(function (raiz) {
  "use strict";
  const SEMENTE = {
    usuarios: [
      { id: "renato",   nome: "Renato (dono)",        sigla: "RC", cargo: "Dono · decide e assina", ativo: true },
      { id: "func01",   nome: "Ana Exemplo",          sigla: "AE", cargo: "Coordenação de projetos", ativo: true },
      { id: "func02",   nome: "Bruno Fictício",       sigla: "BF", cargo: "Analista de sistemas", ativo: true },
      { id: "func03",   nome: "Carla Demonstração",   sigla: "CD", cargo: "Analista de sistemas", ativo: true },
      { id: "func04",   nome: "Diego Modelo",         sigla: "DM", cargo: "Testes e qualidade", ativo: true },
      { id: "func05",   nome: "Elisa Protótipo",      sigla: "EP", cargo: "Analista de sistemas", ativo: true },
      { id: "func06",   nome: "Fábio Amostra",        sigla: "FA", cargo: "Testes e qualidade", ativo: true },
      { id: "func07",   nome: "Gabi Simulada",        sigla: "GS", cargo: "Atendimento ao cliente", ativo: true },
      { id: "func08",   nome: "Hugo Teste",           sigla: "HT", cargo: "Estagiário", ativo: true },
      { id: "func09",   nome: "Íris Ensaio",          sigla: "IE", cargo: "Analista de sistemas", ativo: true },
      { id: "func10",   nome: "João Desligado",       sigla: "JD", cargo: "Ex-colaborador", ativo: false },
    ],
    projetos: [
      { id: "agenda",   sigla: "AG", codigo: "AGD", nome: "Agenda Clínica Demo",     cor: "#2f6bff", sub: "agendamento de consultas", teto_acionamentos: 24 },
      { id: "estoque",  sigla: "ES", codigo: "EST", nome: "Estoque Loja Demo",       cor: "#11894b", sub: "controle de estoque",     teto_acionamentos: 18 },
      { id: "frete",    sigla: "FR", codigo: "FRT", nome: "Portal de Fretes Demo",   cor: "#b26b00", sub: "cotação e rastreio",      teto_acionamentos: 18 },
      { id: "rh",       sigla: "RH", codigo: "RHP", nome: "Ponto e RH Demo",         cor: "#7a3cc4", sub: "ponto eletrônico",        teto_acionamentos: 12 },
      { id: "sol-demo", sigla: "SO", codigo: "SOL", nome: "Estúdio (cópia de ensaio)", cor: "#0a2a6b", sub: "o próprio Estúdio, em ensaio", teto_acionamentos: 6 },
    ],
    permissoes: [
      ...["agenda", "estoque", "frete", "rh", "sol-demo"].map((p) => ({ usuario: "renato", projeto: p, papel: "dono" })),
      { usuario: "func01", projeto: "agenda", papel: "coordenacao" }, { usuario: "func01", projeto: "estoque", papel: "coordenacao" },
      { usuario: "func02", projeto: "agenda", papel: "desenvolvimento" },
      { usuario: "func03", projeto: "estoque", papel: "desenvolvimento" },
      { usuario: "func04", projeto: "agenda", papel: "teste" }, { usuario: "func04", projeto: "estoque", papel: "teste" },
      { usuario: "func05", projeto: "frete", papel: "desenvolvimento" },
      { usuario: "func06", projeto: "frete", papel: "teste" }, { usuario: "func06", projeto: "rh", papel: "teste" },
      { usuario: "func07", projeto: "agenda", papel: "leitura" },
      { usuario: "func08", projeto: "rh", papel: "leitura" },
      { usuario: "func09", projeto: "rh", papel: "desenvolvimento" },
    ],
    agentes: [
      { id: "dev1-claude", nome: "Desenvolvedor 1", executor: true, projetos: ["agenda", "estoque", "frete", "rh", "sol-demo"] },
      { id: "dev-b",       nome: "Executor B (futuro)", executor: true, projetos: ["frete", "rh"] },
      { id: "desenvolvedor-3", nome: "Desenvolvedor 3 (auditoria)", executor: false, projetos: ["agenda", "estoque", "frete", "rh", "sol-demo"] },
    ],
  };
  // Commits fictícios (40 hex) gerados de um texto, só para a demonstração.
  function commitFicticio(txt) {
    const fnv = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
    return [0, 1, 2, 3, 4].map((r) => fnv(r + ":" + txt)).join("");
  }
  const API = { SEMENTE, commitFicticio };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.DadosFicticios = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
