// Cliente da IA Própria (IAP v0.1.8) para o painel do Solutions Estúdio — OD 015, item 1.
// Arquivo único, sem dependência, para colar no SOL (index.html) ou importar como módulo. Contrato: contratos/ia-solutions-openapi.yaml
//
// Uso no SOL v4 (a sessão do Estúdio já existe em `sessao.access_token`):
//   IAP.configurar({ base: "https://yxjpddcuctznrvhzufld.supabase.co/functions/v1/ia-solutions", token: () => sessao.access_token });
//   const conv = await IAP.novaConversa("teste", "Validador de CNPJ");
//   const { resposta } = await IAP.enviar(conv.id, "Como ficou a execução?\nℹ tests 6 ...");
//   const agentes = await IAP.agentes();                    // tela "IAs": modelos e agentes com disponibilidade REAL
//   const rota = await IAP.rotear("teste", "implemente a tela de clientes");   // prévia da seleção automática
//   const memoria = await IAP.buscarMemoria("teste", "o que decidimos sobre a âncora?");
//   const doc = await IAP.documentoMemoria("teste");        // Markdown da memória vigente
//   const atividades = await IAP.atividades("teste");
// O login usado é o do Estúdio (cabeçalho X-Login: estudio). O e-mail precisa estar em ia_operadores da IAP.
// Nenhum segredo aqui: só a sessão do próprio usuário. Respostas "indisponivel" (503) e "Não respondido agora" são honestas.
(function (raiz) {
  let cfg = { base: "", token: () => "" };
  async function chamar(metodo, rota, corpo) {
    if (!cfg.base) throw new Error("IAP.configurar({ base, token }) antes de usar");
    const r = await fetch(cfg.base.replace(/\/$/, "") + rota, { method: metodo,
      headers: { Authorization: "Bearer " + (await cfg.token()), "X-Login": "estudio", "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get("content-type") || "";
    const dados = tipo.includes("markdown") ? await r.text() : await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((dados && (dados.erro || dados.indisponivel)) || "HTTP " + r.status); e.status = r.status; e.dados = dados; throw e; }
    return dados;
  }
  const enc = encodeURIComponent;
  const IAP = {
    configurar(c) { cfg = { ...cfg, ...c }; },
    saude: () => fetch(cfg.base.replace(/\/$/, "") + "/ia/v1/saude").then((r) => r.json()),
    // conversa e histórico
    conversas: (projeto) => chamar("GET", "/ia/v1/conversas?projeto=" + enc(projeto)),
    novaConversa: (projeto, titulo) => chamar("POST", "/ia/v1/conversas", { projeto, titulo }),
    mensagens: (conversa) => chamar("GET", "/ia/v1/conversas/" + enc(conversa) + "/mensagens"),
    enviar: (conversa, conteudo, { anexos, agente = "auto", sensivel = false } = {}) =>
      chamar("POST", "/ia/v1/conversas/" + enc(conversa) + "/mensagens", { conteudo, anexos, agente, sensivel }),
    // documentos e imagens (até 5 MB): arquivo = File/Blob do <input type=file>
    async anexar(projeto, arquivo, conversa) {
      const b = new Uint8Array(await arquivo.arrayBuffer()); let s = "";
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
      return chamar("POST", "/ia/v1/anexos", { projeto, conversa, nome: arquivo.name, tipo_mime: arquivo.type || "application/octet-stream", conteudo_base64: btoa(s) });
    },
    // seleção de IAs
    agentes: () => chamar("GET", "/ia/v1/agentes"),
    rotear: (projeto, texto, anexos) => chamar("POST", "/ia/v1/rotear", { projeto, texto, anexos }),
    // memória por projeto
    buscarMemoria: (projeto, q, tipos) => chamar("GET", "/ia/v1/projetos/" + enc(projeto) + "/memoria?q=" + enc(q || "") + (tipos ? "&tipos=" + enc(tipos.join(",")) : "")),
    registrarMemoria: (projeto, item) => chamar("POST", "/ia/v1/projetos/" + enc(projeto) + "/memoria", item),   // {tipo, titulo, conteudo, justificativa?}
    documentoMemoria: (projeto) => chamar("GET", "/ia/v1/projetos/" + enc(projeto) + "/memoria/documento"),
    pacoteMemoria: (projeto, { sensiveis = false, anexos = false } = {}) =>
      chamar("GET", "/ia/v1/projetos/" + enc(projeto) + "/memoria/pacote?" + [sensiveis && "sensiveis=1", anexos && "anexos=1"].filter(Boolean).join("&")),
    partilhar: (projeto, destino, tipos, dias = 30) => chamar("POST", "/ia/v1/projetos/" + enc(projeto) + "/partilhas", { destino, tipos, dias }),
    // acompanhamento e análise sem modelo
    atividades: (projeto, limite = 50) => chamar("GET", "/ia/v1/atividades?projeto=" + enc(projeto) + "&limite=" + limite),
    analisar: (projeto, tipo, material) => chamar("POST", "/ia/v1/analisar", { projeto, tipo, material }),
  };
  raiz.IAP = IAP;
  if (typeof module !== "undefined") module.exports = IAP;
})(typeof window !== "undefined" ? window : globalThis);
