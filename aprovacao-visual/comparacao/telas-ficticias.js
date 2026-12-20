/*
 * Telas FICTÍCIAS para a comparação visual (D6, Demanda nº 20, etapa 5). Nenhum cliente real, nenhuma pessoa real.
 * Uma tela de agenda em 3 versões, com alterações conhecidas (servem de gabarito para os testes):
 *   atual      → banner de aviso, filtros à direita, botão "Confirmar chegada" azul
 *   proposta 1 → banner REMOVIDO, botão "Novo agendamento" ADICIONADO, botão "Confirmar chegada" ALTERADO (verde),
 *                cartão de filtros DESLOCADO para baixo, data do subtítulo ALTERADA
 *   proposta 2 → atende 2 ajustes: "Confirmar chegada" volta ao azul da marca; "Novo agendamento" vira contorno
 * Também reaproveita as revisões fictícias da marcação (etapas 1–3), se DadosFicticios estiver carregado.
 */
(function (raiz) {
  "use strict";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const F = 'font-family="Segoe UI, Arial, sans-serif"';
  const W = 1280, H = 800, COR = "#5a67d8";

  function agenda(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    s += `<rect width="${W}" height="${H}" fill="#f3f5f9"/>`;
    s += `<rect width="${W}" height="64" fill="${COR}"/><circle cx="36" cy="32" r="14" fill="#fff" opacity=".9"/>`;
    s += `<text x="62" y="39" ${F} font-size="20" font-weight="700" fill="#fff">Clínica Horizonte (fictícia)</text>`;
    s += `<text x="${W - 24}" y="39" ${F} font-size="14" fill="#fff" text-anchor="end" opacity=".85">Recepção · usuário fictício</text>`;
    s += `<rect y="64" width="220" height="${H - 64}" fill="#fff"/><rect x="219" y="64" width="1" height="${H - 64}" fill="#e3e7ef"/>`;
    ["Início", "Agenda", "Pacientes", "Financeiro", "Relatórios", "Ajustes"].forEach((t, i) => {
      const y = 96 + i * 46, on = i === 1;
      if (on) s += `<rect x="12" y="${y - 22}" width="196" height="38" rx="9" fill="${COR}" opacity=".12"/>`;
      s += `<text x="32" y="${y + 3}" ${F} font-size="15" font-weight="${on ? 700 : 400}" fill="${on ? COR : "#4a5568"}">${t}</text>`;
    });
    s += `<text x="252" y="118" ${F} font-size="28" font-weight="700" fill="#1a202c">Check-in do paciente</text>`;
    s += `<text x="252" y="146" ${F} font-size="15" fill="#718096">Agenda de hoje · ${v === 0 ? "20/12/2026" : "21/12/2026"}</text>`;
    // botão novo (propostas)
    if (v === 1) s += `<rect x="1040" y="92" width="208" height="44" rx="10" fill="#2f9e44"/><text x="1144" y="120" ${F} font-size="15" font-weight="700" fill="#fff" text-anchor="middle">+ Novo agendamento</text>`;
    if (v === 2) s += `<rect x="1041" y="93" width="206" height="42" rx="10" fill="#fff" stroke="${COR}" stroke-width="2"/><text x="1144" y="120" ${F} font-size="15" font-weight="700" fill="${COR}" text-anchor="middle">+ Novo agendamento</text>`;
    // banner (só na atual)
    if (v === 0) s += `<rect x="252" y="170" width="700" height="44" rx="10" fill="#fff3bf"/><text x="272" y="198" ${F} font-size="15" fill="#7c5e00">Aviso: o sistema fica em manutenção hoje às 22h.</text>`;
    // tabela
    const linhas = [["08:00", "Paciente Exemplo A", "Consulta", "Aguardando"], ["08:30", "Paciente Exemplo B", "Retorno", "Confirmado"],
      ["09:00", "Paciente Exemplo C", "Exame", "Aguardando"], ["09:30", "Paciente Exemplo D", "Consulta", "Faltou"], ["10:00", "Paciente Exemplo E", "Retorno", "Confirmado"]];
    const tx = 252, ty = 240, tw = 700;
    s += `<rect x="${tx}" y="${ty}" width="${tw}" height="44" fill="#e2e8f0"/>`;
    ["Hora", "Paciente", "Tipo", "Situação"].forEach((t, i) => (s += `<text x="${tx + 16 + [0, 90, 380, 540][i]}" y="${ty + 28}" ${F} font-size="14" font-weight="700" fill="#4a5568">${t}</text>`));
    linhas.forEach((l, k) => {
      const y = ty + 44 + k * 52;
      s += `<rect x="${tx}" y="${y}" width="${tw}" height="52" fill="${k % 2 ? "#f8fafc" : "#fff"}"/>`;
      l.forEach((t, i) => (s += `<text x="${tx + 16 + [0, 90, 380, 540][i]}" y="${y + 32}" ${F} font-size="15" fill="#2d3748">${esc(t)}</text>`));
    });
    // cartão de filtros: à direita na atual, embaixo nas propostas
    const [fx, fy] = v === 0 ? [990, 170] : [252, 560];
    s += `<rect x="${fx}" y="${fy}" width="258" height="150" rx="14" fill="#fff" stroke="#e2e8f0"/>`;
    s += `<text x="${fx + 18}" y="${fy + 34}" ${F} font-size="16" font-weight="700" fill="#1a202c">Filtros</text>`;
    s += `<rect x="${fx + 18}" y="${fy + 52}" width="222" height="34" rx="8" fill="#edf2f7"/><text x="${fx + 30}" y="${fy + 74}" ${F} font-size="13" fill="#718096">Profissional: todos</text>`;
    s += `<rect x="${fx + 18}" y="${fy + 96}" width="222" height="34" rx="8" fill="#edf2f7"/><text x="${fx + 30}" y="${fy + 118}" ${F} font-size="13" fill="#718096">Situação: todas</text>`;
    // botão principal
    const corBt = v === 1 ? "#2f9e44" : COR;
    s += `<rect x="1000" y="700" width="248" height="56" rx="12" fill="${corBt}"/><text x="1124" y="734" ${F} font-size="17" font-weight="700" fill="#fff" text-anchor="middle">Confirmar chegada</text>`;
    return s + "</svg>";
  }

  // gabarito do que mudou (para os testes e para conferir a detecção)
  const GABARITO = {
    "atual→proposta1": [
      { tipo: "removido", perto: [252, 170, 700, 44], o_que: "banner de aviso" },
      { tipo: "adicionado", perto: [1040, 92, 208, 44], o_que: "botão Novo agendamento" },
      { tipo: "alterado", perto: [1000, 700, 248, 56], o_que: "cor do Confirmar chegada" },
      { tipo: "deslocado", perto: [990, 170, 258, 150], para: [252, 560, 258, 150], o_que: "cartão de filtros" },
      { tipo: "alterado", perto: [252, 130, 200, 20], o_que: "data do subtítulo" },
    ],
  };

  const pessoas = [
    { id: "ana", nome: "Ana Lima", papel: "revisor", rotulo: "Revisora (fictícia)", cor: "#2f6bff" },
    { id: "bruno", nome: "Bruno Rocha", papel: "desenvolvedor", rotulo: "Desenvolvedor (fictício)", cor: "#11894b" },
    { id: "carla", nome: "Carla Dias", papel: "leitura", rotulo: "Só leitura (fictícia)", cor: "#8a97b2" },
  ];
  const casos = [{
    id: "CMP-0001", titulo: "Agenda · Check-in do paciente", projeto: "EXE", versao: "12", origem: "Telas fictícias da etapa 5",
    versoes: [{ papel: "atual", rotulo: "Versão atual (em uso)", imagem: svgUrl(agenda(0)) },
      { papel: "proposta", rotulo: "Proposta 1", imagem: svgUrl(agenda(1)) }, { papel: "proposta", rotulo: "Proposta 2", imagem: svgUrl(agenda(2)) }],
  }];
  // reaproveita as revisões fictícias da marcação (etapas 1–3)
  const DF = raiz.DadosFicticios;
  if (DF && DF.revisoes) DF.revisoes.forEach((r, i) => casos.push({ id: "CMP-" + String(i + 2).padStart(4, "0"), titulo: r.titulo, projeto: r.projeto, versao: "", origem: "Revisão " + r.id + " (marcação, etapas 1–3)",
    versoes: r.versoes.map((v) => ({ papel: v.papel, rotulo: v.rotulo, imagem: v.imagem })) }));

  const api = { agenda, svgUrl, GABARITO, pessoas, casos, LARGURA: W, ALTURA: H };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.TelasComparacao = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
