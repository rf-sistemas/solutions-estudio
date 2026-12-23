/*
 * Dados FICTÍCIOS do protótipo de aprovação visual (D6). Nenhum cliente real, nenhuma pessoa real.
 * As telas de exemplo são SVG gerados aqui mesmo (sem arquivos externos, sem rede).
 */
(function (raiz) {
  "use strict";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const F = 'font-family="Segoe UI, Arial, sans-serif"';

  // Tela de sistema genérica (1280×800): topo, menu, título, cartões/tabela, botão principal.
  function telaSistema(o) {
    const W = 1280, H = 800, cor = o.cor || "#3b5bdb", fundo = o.fundo || "#f3f5f9";
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    s += `<rect width="${W}" height="${H}" fill="${fundo}"/>`;
    s += `<rect width="${W}" height="64" fill="${o.topo || cor}"/><circle cx="36" cy="32" r="14" fill="#fff" opacity=".9"/>`;
    s += `<text x="62" y="39" ${F} font-size="20" font-weight="700" fill="#fff">${esc(o.marca)}</text>`;
    s += `<text x="${W - 24}" y="39" ${F} font-size="14" fill="#fff" text-anchor="end" opacity=".85">${esc(o.usuario || "Usuário fictício")}</text>`;
    if (o.menu !== false) {
      s += `<rect y="64" width="220" height="${H - 64}" fill="#fff"/><rect x="219" y="64" width="1" height="${H - 64}" fill="#e3e7ef"/>`;
      (o.itens || ["Início", "Agenda", "Pacientes", "Financeiro", "Relatórios", "Ajustes"]).forEach((t, i) => {
        const y = 96 + i * 46, on = i === (o.ativo ?? 1);
        if (on) s += `<rect x="12" y="${y - 22}" width="196" height="38" rx="9" fill="${cor}" opacity=".12"/>`;
        s += `<text x="32" y="${y + 3}" ${F} font-size="15" font-weight="${on ? 700 : 400}" fill="${on ? cor : "#4a5568"}">${esc(t)}</text>`;
      });
    }
    const x0 = o.menu === false ? 40 : 252;
    s += `<text x="${x0}" y="118" ${F} font-size="28" font-weight="700" fill="#1a202c">${esc(o.titulo)}</text>`;
    s += `<text x="${x0}" y="146" ${F} font-size="15" fill="#718096">${esc(o.subtitulo || "")}</text>`;
    s += o.corpo(x0, W, H, cor);
    return s + "</svg>";
  }
  const btn = (x, y, w, h, cor, txt, tam = 15) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(10, h / 2)}" fill="${cor}"/><text x="${x + w / 2}" y="${y + h / 2 + tam / 3}" ${F} font-size="${tam}" font-weight="700" fill="#fff" text-anchor="middle">${esc(txt)}</text>`;
  const pacientes = [["08:00", "Paciente Exemplo A", "Consulta", "Aguardando"], ["08:30", "Paciente Exemplo B", "Retorno", "Confirmado"],
    ["09:00", "Paciente Exemplo C", "Exame", "Aguardando"], ["09:30", "Paciente Exemplo D", "Consulta", "Faltou"], ["10:00", "Paciente Exemplo E", "Retorno", "Confirmado"]];

  function agendaAtual() {
    return telaSistema({ marca: "Clínica Horizonte (fictícia)", titulo: "Check-in do paciente", subtitulo: "Agenda de hoje · 20/12/2026", cor: "#5a67d8", corpo: (x, W) => {
      let s = `<rect x="${x}" y="176" width="${W - x - 32}" height="44" fill="#e2e8f0"/>`;
      ["Hora", "Paciente", "Tipo", "Situação", ""].forEach((t, i) => (s += `<text x="${x + 16 + i * 200}" y="204" ${F} font-size="14" font-weight="700" fill="#2d3748">${t}</text>`));
      pacientes.forEach((p, i) => {
        const y = 220 + i * 52;
        s += `<rect x="${x}" y="${y}" width="${W - x - 32}" height="52" fill="${i % 2 ? "#f7fafc" : "#fff"}"/>`;
        p.forEach((t, j) => (s += `<text x="${x + 16 + j * 200}" y="${y + 32}" ${F} font-size="14" fill="#4a5568">${esc(t)}</text>`));
        s += `<text x="${x + 816}" y="${y + 32}" ${F} font-size="13" fill="#5a67d8" text-decoration="underline">fazer check-in</text>`;
      });
      s += btn(W - 32 - 120, 510, 120, 30, "#a0aec0", "Imprimir", 12);
      return s;
    } });
  }
  function agendaProposta(n) {
    const verde = n === 2 ? "#12805c" : "#2f855a";
    return telaSistema({ marca: "Clínica Horizonte (fictícia)", titulo: "Check-in do paciente", subtitulo: n === 2 ? "Hoje · 5 pacientes · 2 aguardando" : "Agenda de hoje · 20/12/2026", cor: "#2b6cb0", corpo: (x, W) => {
      let s = "";
      if (n === 2) { // busca + filtros
        s += `<rect x="${x}" y="170" width="420" height="44" rx="10" fill="#fff" stroke="#cbd5e0"/><text x="${x + 18}" y="198" ${F} font-size="15" fill="#a0aec0">Buscar paciente pelo nome…</text>`;
        ["Todos", "Aguardando", "Confirmados"].forEach((t, i) => (s += `<rect x="${x + 440 + i * 130}" y="174" width="118" height="36" rx="18" fill="${i === 1 ? "#2b6cb0" : "#e2e8f0"}"/><text x="${x + 499 + i * 130}" y="197" ${F} font-size="14" text-anchor="middle" fill="${i === 1 ? "#fff" : "#2d3748"}">${t}</text>`));
      }
      const y0 = n === 2 ? 236 : 180, cw = (W - x - 32 - 32) / 3;
      pacientes.slice(0, n === 2 ? 3 : 5).forEach((p, i) => {
        const col = i % 3, lin = Math.floor(i / 3), cx = x + col * (cw + 16), cy = y0 + lin * 190;
        const st = p[3], corSt = st === "Confirmado" ? "#2f855a" : st === "Faltou" ? "#c53030" : "#b7791f";
        s += `<rect x="${cx}" y="${cy}" width="${cw}" height="172" rx="14" fill="#fff" stroke="#e2e8f0"/>`;
        s += `<text x="${cx + 20}" y="${cy + 38}" ${F} font-size="26" font-weight="700" fill="#1a202c">${p[0]}</text>`;
        s += `<rect x="${cx + cw - 128}" y="${cy + 18}" width="108" height="28" rx="14" fill="${corSt}" opacity=".14"/><text x="${cx + cw - 74}" y="${cy + 37}" ${F} font-size="13" font-weight="700" fill="${corSt}" text-anchor="middle">${st}</text>`;
        s += `<text x="${cx + 20}" y="${cy + 72}" ${F} font-size="17" fill="#2d3748">${esc(p[1])}</text><text x="${cx + 20}" y="${cy + 96}" ${F} font-size="14" fill="#718096">${p[2]}</text>`;
        s += btn(cx + 20, cy + 116, cw - 40, 40, st === "Faltou" ? "#a0aec0" : verde, st === "Faltou" ? "Remarcar" : "Fazer check-in");
      });
      if (n === 2) s += `<text x="${x}" y="${y0 + 214}" ${F} font-size="14" fill="#718096">Mostrando 3 de 5 · rolar para ver mais</text>`;
      return s;
    } });
  }
  function financeiro(n) {
    return telaSistema({ marca: "Mercado Bom Preço (fictício)", titulo: "Resumo do mês", subtitulo: "Dezembro de 2026 · valores fictícios", ativo: 3,
      itens: ["Início", "Vendas", "Estoque", "Financeiro", "Relatórios"], cor: n ? "#0f766e" : "#6b46c1", corpo: (x, W) => {
        let s = "";
        const kpi = [["Entradas", "R$ 48.210"], ["Saídas", "R$ 31.905"], ["Saldo", "R$ 16.305"]];
        kpi.forEach((k, i) => {
          const cx = x + i * 300;
          s += `<rect x="${cx}" y="172" width="280" height="${n ? 110 : 90}" rx="12" fill="#fff" stroke="#e2e8f0"/>`;
          s += `<text x="${cx + 20}" y="204" ${F} font-size="14" fill="#718096">${k[0]}</text><text x="${cx + 20}" y="${n ? 250 : 242}" ${F} font-size="${n ? 32 : 24}" font-weight="700" fill="${i === 2 && n ? "#0f766e" : "#1a202c"}">${k[1]}</text>`;
        });
        const gy = n ? 310 : 290, gh = 300, vals = [32, 45, 38, 52, 61, 48, 70, 66, 58, 74, 80, 72];
        s += `<rect x="${x}" y="${gy}" width="${W - x - 32}" height="${gh + 60}" rx="12" fill="#fff" stroke="#e2e8f0"/>`;
        s += `<text x="${x + 20}" y="${gy + 32}" ${F} font-size="16" font-weight="700" fill="#2d3748">Vendas por dia (amostra)</text>`;
        vals.forEach((v, i) => {
          const bw = 44, bx = x + 40 + i * 76, bh = v * 3.2;
          s += `<rect x="${bx}" y="${gy + gh + 20 - bh}" width="${bw}" height="${bh}" rx="${n ? 6 : 0}" fill="${n ? "#14b8a6" : "#9f7aea"}"/>`;
        });
        return s;
      } });
  }
  function login(n) {
    const W = 1280, H = 800;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${n ? "#0b1f4d" : "#edf2f7"}"/>`;
    const cx = W / 2 - 210, cy = n ? 150 : 170;
    s += `<rect x="${cx}" y="${cy}" width="420" height="${n ? 500 : 440}" rx="${n ? 20 : 6}" fill="#fff"/>`;
    s += `<circle cx="${W / 2}" cy="${cy + 66}" r="30" fill="${n ? "#2f6bff" : "#a0aec0"}"/>`;
    s += `<text x="${W / 2}" y="${cy + 136}" ${F} font-size="24" font-weight="700" fill="#1a202c" text-anchor="middle">Transportes Rota Sul (fictícia)</text>`;
    ["E-mail", "Senha"].forEach((t, i) => {
      const y = cy + 170 + i * 84;
      s += `<text x="${cx + 36}" y="${y}" ${F} font-size="14" fill="#4a5568">${t}</text><rect x="${cx + 36}" y="${y + 10}" width="348" height="${n ? 48 : 38}" rx="8" fill="#fff" stroke="#cbd5e0"/>`;
    });
    s += btn(cx + 36, cy + (n ? 360 : 340), 348, n ? 52 : 40, n ? "#2f6bff" : "#718096", "Entrar", n ? 18 : 15);
    if (n) s += `<text x="${W / 2}" y="${cy + 450}" ${F} font-size="14" fill="#2f6bff" text-anchor="middle">Esqueci minha senha</text>`;
    return s + "</svg>";
  }

  const pessoas = [
    { id: "ana", nome: "Ana Lima", papel: "revisor", rotulo: "Revisora (fictícia)", cor: "#2f6bff" },
    { id: "bruno", nome: "Bruno Rocha", papel: "desenvolvedor", rotulo: "Desenvolvedor (fictício)", cor: "#11894b" },
    { id: "carla", nome: "Carla Dias", papel: "leitura", rotulo: "Só leitura (fictícia)", cor: "#8a97b2" },
  ];
  const revisoes = [
    { id: "REV-0001", titulo: "Agenda · Check-in do paciente", projeto: "Clínica Horizonte (fictícia)",
      versoes: [{ papel: "atual", rotulo: "Versão atual (em uso)", svg: agendaAtual() },
        { papel: "proposta", rotulo: "Proposta 1", svg: agendaProposta(1) }, { papel: "proposta", rotulo: "Proposta 2", svg: agendaProposta(2) }],
      comentario: "Troquei a tabela por cartões e deixei o check-in em um toque. Na proposta 2 entrou busca e filtro." },
    { id: "REV-0002", titulo: "Financeiro · Resumo do mês", projeto: "Mercado Bom Preço (fictício)",
      versoes: [{ papel: "atual", rotulo: "Versão atual (em uso)", svg: financeiro(0) }, { papel: "proposta", rotulo: "Proposta 1", svg: financeiro(1) }],
      comentario: "Números maiores e nova paleta. Cores ainda a confirmar." },
    { id: "REV-0003", titulo: "Login do aplicativo", projeto: "Transportes Rota Sul (fictícia)",
      versoes: [{ papel: "atual", rotulo: "Versão atual (em uso)", svg: login(0) }, { papel: "proposta", rotulo: "Proposta 1", svg: login(1) }],
      comentario: "Campos maiores para uso no tablet e link de recuperar senha." },
  ];
  revisoes.forEach((r) => r.versoes.forEach((v) => { v.imagem = svgUrl(v.svg); delete v.svg; }));

  const api = { pessoas, revisoes, svgUrl };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.DadosFicticios = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
