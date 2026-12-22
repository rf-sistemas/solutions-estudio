/* D6 · SOL20-BOTAO-01 — bateria de imagens FICTÍCIAS com gabarito (nomes, valores e telas inventados).
 * Cada cena desenha uma tela no canvas, com texto de verdade, e diz onde as marcações estão e o que a leitura tem de responder.
 * Cada cena roda de dois jeitos: marcação na camada ("camada") e a mesma marcação já desenhada dentro da imagem ("print").
 * esperado: alvo por marcação ("T1.L3" = tabela 1, linha 3; "bloco:nome"; "regiao") ou conflito: tipo da pergunta.
 */
(function (raiz) {
  "use strict";
  const FONTE = '"Segoe UI", "DejaVu Sans", Arial, sans-serif';
  const NOMES = ["Mercado Aurora", "Transportes Gama", "Padaria Sol Nascente", "Oficina Três Rios", "Papelaria Central", "Gráfica Horizonte", "Clínica Bem Viver", "Elétrica Faísca", "Construtora Pedra Alta", "Floricultura Jasmim"];
  const VAL = ["R$ 480,00", "R$ 1.234,56", "R$ 92,10", "R$ 7.800,00", "R$ 315,75", "R$ 2.040,00", "R$ 660,00", "R$ 149,90", "R$ 18.500,00", "R$ 73,20"], SIT = ["Pago", "Aberto", "Vencido", "Pago", "Aberto", "Pago", "Vencido", "Aberto", "Pago", "Aberto"];
  /** tabela fictícia: devolve as posições reais (gabarito), vindas do desenho e não da leitura */
  function tabela(g, { x = 60, y = 150, w = 900, h = 40, n = 6, estilo = "divisas", px = 15, cab = true, escuro = false }) {
    const cols = [0, 0.42, 0.66, 0.84, 1].map((k) => Math.round(x + w * k)), L = []; g.textBaseline = "middle";
    const cor = escuro ? { t: "#dfe8ff", b: "#2a3a5e", c: "#1c2b4d", z: "#16233f", f: "#101a31" } : { t: "#0f1b33", b: "#dbe3f2", c: "#e9effa", z: "#f1f5fc", f: "#ffffff" };
    if (estilo !== "alinhada") { g.fillStyle = cor.f; g.fillRect(x, y, w, h * (n + (cab ? 1 : 0))); }
    for (let i = 0; i < n + (cab ? 1 : 0); i++) {
      const y0 = y + i * h, ehCab = cab && i === 0, k = cab ? i - 1 : i;
      if (ehCab && estilo !== "alinhada") { g.fillStyle = cor.c; g.fillRect(x, y0, w, h); }
      if (!ehCab && estilo === "zebra" && k % 2) { g.fillStyle = cor.z; g.fillRect(x, y0, w, h); }
      if (estilo === "divisas" || estilo === "grade") { g.fillStyle = cor.b; g.fillRect(x, y0 + h - 1, w, 1); }
      g.fillStyle = cor.t; g.font = `${ehCab ? 700 : 400} ${px}px ${FONTE}`;
      const tx = ehCab ? ["Fornecedor", "Vencimento", "Valor", "Situação"] : [NOMES[k % 10], `${String(3 + k * 2).padStart(2, "0")}/02/2027`, VAL[k % 10], SIT[k % 10]];
      tx.forEach((t, c) => g.fillText(t, cols[c] + 14, y0 + h / 2 + 1));
      if (!ehCab) L.push({ n: k + 1, y0, y1: y0 + h, ym: y0 + h / 2 }); else L.cab = { y0, y1: y0 + h, ym: y0 + h / 2 };
    }
    if (estilo === "grade") { g.fillStyle = cor.b; for (const c of cols) g.fillRect(c, y, 1, h * (n + 1)); g.fillRect(x, y, w, 1); }
    return { L, cols, x, y, w, h, xm: (c) => (cols[c] + cols[c + 1]) / 2 };
  }
  function pagina(g, W, H, titulo, { escuro = false } = {}) {
    g.fillStyle = escuro ? "#0b1428" : "#f3f6fb"; g.fillRect(0, 0, W, H); g.fillStyle = "#0a2a6b"; g.fillRect(0, 0, W, 56);
    g.fillStyle = "#fff"; g.font = `700 18px ${FONTE}`; g.textBaseline = "middle"; g.fillText("EMPRESA FICTÍCIA", 24, 29); g.fillStyle = escuro ? "#dfe8ff" : "#0f1b33"; g.font = `700 22px ${FONTE}`; g.fillText(titulo, 60, 100);
  }
  function botao(g, x, y, w, h, t, cheio) { g.fillStyle = cheio ? "#2f6bff" : "#fff"; g.fillRect(x, y, w, h); g.strokeStyle = cheio ? "#2f6bff" : "#9fb0cf"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); g.fillStyle = cheio ? "#fff" : "#0f1b33"; g.font = `600 15px ${FONTE}`; g.textBaseline = "middle"; g.textAlign = "center"; g.fillText(t, x + w / 2, y + h / 2 + 1); g.textAlign = "left"; return { x0: x, y0: y, x1: x + w, y1: y + h, xm: x + w / 2, ym: y + h / 2 }; }
  const V = "#e53935", AM = "#fdd835", RX = "#d500f9";
  const seta = (a, b, e = 5, cor = V) => ({ tipo: "seta", cor, espessura: e, pontos: [a, b] });
  const caixaF = (tipo, x0, y0, x1, y1, e = 4, cor = V) => ({ tipo, cor, espessura: e, pontos: [[x0, y0], [x1, y1]] });
  const desta = (x0, x1, y, e, cor = AM) => ({ tipo: "destacador", cor, espessura: e, pontos: [[x0, y], [x1, y]] });
  const texto = (x, y, t, tam = 20, cor = V) => ({ tipo: "texto", cor, espessura: 3, tamanho: tam, texto: t, pontos: [[x, y]] });
  // tremor fixo (sem sorteio): a mesma cena sai sempre igual
  const tremor = (i, a) => Math.sin(i * 1.7) * a + Math.cos(i * 0.9 + 1) * a * 0.6;
  const caneta = (pts, e = 4, cor = V) => ({ tipo: "caneta", cor, espessura: e, pontos: pts });
  const reta = (a, b, n = 24, t = 0.8) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n + (i && i < n ? tremor(i, t) : 0), a[1] + (b[1] - a[1]) * i / n + (i && i < n ? tremor(i + 5, t) : 0)]);
  function setaMao(a, b, cab = 22) { const g = Math.atan2(b[1] - a[1], b[0] - a[0]), p = (s) => [b[0] - cab * Math.cos(g + s), b[1] - cab * Math.sin(g + s)]; return [caneta(reta(a, b)), caneta([...reta(p(0.55), b, 8, 0.3), ...reta(b, p(-0.55), 8, 0.3)])]; }
  const voltaMao = (cx, cy, rx, ry) => caneta(Array.from({ length: 61 }, (_, i) => { const a = -1 + i / 60 * 2 * Math.PI * 1.02; return [cx + (rx + tremor(i / 4, 1.6)) * Math.cos(a), cy + (ry + tremor(i / 4 + 3, 1.2)) * Math.sin(a)]; }));

  const T1 = { titulo: "Contas a pagar" };
  const cena = (id, nome, tam, faz, op = {}) => ({ id, nome, w: tam[0], h: tam[1], faz, ...op });
  const HD = [1280, 720];
  const CENAS = [
    // ---- setas na tabela
    cena("S01", "Seta no meio da linha 3", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1130, 420], [t.cols[4] - 30, t.L[2].ym])], esperado: [{ alvo: "T1.L3", coluna: 4 }] }; }),
    cena("S02", "Seta ENTRE as linhas 3 e 4 (na divisa)", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1130, 400], [t.cols[4] - 30, t.L[2].y1])], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L3", "T1.L4"] }] }; }),
    cena("S03", "Seta 5 px abaixo da divisa das linhas 3 e 4", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1130, 440], [t.cols[4] - 30, t.L[3].y0 + 5])], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L3", "T1.L4"] }] }; }),
    cena("S04", "Seta vinda de fora, parou antes da tabela", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1150, t.L[4].ym], [t.x + t.w + 18, t.L[4].ym])], esperado: [{ alvo: "T1.L5" }] }; }),
    cena("S05", "Tabela zebrada sem divisas, seta na divisa 2 e 3", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "zebra" }); return { t, formas: [seta([1130, 200], [t.cols[4] - 40, t.L[1].y1 + 1])], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L2", "T1.L3"] }] }; }),
    cena("S06", "Tabela zebrada, seta clara na linha 6", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "zebra" }); return { t, formas: [seta([1130, 560], [t.cols[4] - 40, t.L[5].ym])], esperado: [{ alvo: "T1.L6" }] }; }),
    cena("S07", "Linhas baixas (26 px), seta no meio da linha 7", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { h: 26, n: 10, px: 13 }); return { t, formas: [seta([1130, 300], [t.cols[4] - 30, t.L[6].ym], 4)], esperado: [{ alvo: "T1.L7" }] }; }),
    cena("S08", "Linhas baixas (26 px), seta entre 7 e 8", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { h: 26, n: 10, px: 13 }); return { t, formas: [seta([1130, 300], [t.cols[4] - 30, t.L[6].y1 - 2], 4)], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L7", "T1.L8"] }] }; }),
    cena("S09", "Seta entre o cabeçalho e a linha 1", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1130, 120], [t.cols[4] - 30, t.L[0].y0])], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.cab", "T1.L1"] }] }; }),
    cena("S10", "Seta de cima para baixo, ponta na linha 2", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([700, 90], [t.xm(2), t.L[1].ym])], esperado: [{ alvo: "T1.L2", coluna: 3 }] }; }),
    cena("S11", "Tabela com grade, seta na divisa das colunas 2 e 3", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "grade" }); return { t, formas: [seta([t.cols[2], 640], [t.cols[2], t.L[4].ym])], esperado: [{ conflito: "entre_colunas" }] }; }),
    cena("S12", "Tema escuro, seta na linha 4", HD, (g) => { pagina(g, ...HD, T1.titulo, { escuro: true }); const t = tabela(g, { escuro: true }); return { t, formas: [seta([1130, 300], [t.cols[4] - 30, t.L[3].ym], 5, "#ff5252")], esperado: [{ alvo: "T1.L4" }] }; }),
    cena("S13", "Print de tablet 2560×1600, seta entre 5 e 6", [2560, 1600], (g) => { pagina(g, 2560, 1600, T1.titulo); const t = tabela(g, { x: 120, y: 260, w: 1900, h: 84, n: 9, px: 30 }); return { t, formas: [seta([2380, 900], [t.cols[4] - 60, t.L[4].y1 + 3], 10)], esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L5", "T1.L6"] }] }; }),
    cena("S14", "Print de tablet 2560×1600, seta na linha 8", [2560, 1600], (g) => { pagina(g, 2560, 1600, T1.titulo); const t = tabela(g, { x: 120, y: 260, w: 1900, h: 84, n: 9, px: 30 }); return { t, formas: [seta([2380, 700], [t.cols[4] - 60, t.L[7].ym], 10)], esperado: [{ alvo: "T1.L8" }] }; }),
    cena("S15", "Tabela só com texto alinhado (sem divisa nem fundo)", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "alinhada", h: 38 }); return { t, formas: [seta([1130, 400], [t.cols[4] - 30, t.L[3].ym])], esperado: [{ alvo: "T1.L5" }], obs: "sem fundo diferente, o cabeçalho conta como 1ª linha, e a leitura avisa “contando de cima”" }; }),
    cena("S16", "Duas setas: linha 1 clara e divisa 5 e 6", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1130, 120], [t.cols[4] - 30, t.L[0].ym]), seta([1130, 520], [t.cols[4] - 30, t.L[4].y1])], esperado: [{ alvo: "T1.L1" }, { conflito: "entre_linhas", opcoes: ["T1.L5", "T1.L6"] }] }; }),
    cena("S17", "Seta à mão (haste e ponta separadas) na linha 2", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: setaMao([1140, 330], [t.cols[4] - 20, t.L[1].ym]), esperado: [{ alvo: "T1.L2", tipo: "seta" }] }; }),
    cena("S18", "Seta à mão entre as linhas 4 e 5", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: setaMao([1140, 250], [t.cols[4] - 20, t.L[3].y1]), esperado: [{ conflito: "entre_linhas", opcoes: ["T1.L4", "T1.L5"], tipo: "seta" }] }; }),
    cena("S19", "Traço reto sem ponta desenhada", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [caneta(reta([1140, 520], [t.cols[4] - 20, t.L[2].ym]))], esperado: [{ conflito: "sem_ponta" }] }; }),
    cena("S20", "Só fundo no cabeçalho; linha 2 destacada e seta logo abaixo dela", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "solta" }); return { t, formas: [desta(t.x, t.x + t.w, t.L[1].ym, t.h - 2), seta([900, 470], [t.xm(2), t.L[2].y0 + 12])], esperado: [{ alvo: "T1.L2", tipo: "destacador" }, { conflito: "seta_ou_marca", opcoes: ["T1.L3", "T1.L2"] }] }; }),
    cena("S21", "Só fundo no cabeçalho, seta na linha 5", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, { estilo: "solta" }); return { t, formas: [seta([1130, 520], [t.cols[4] - 40, t.L[4].ym])], esperado: [{ alvo: "T1.L5" }] }; }),
    // ---- setas fora de tabela
    cena("B01", "Seta para o botão Salvar", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); const s = botao(g, 760, 560, 180, 44, "Salvar", true); botao(g, 960, 560, 180, 44, "Cancelar"); return { alvos: { salvar: s }, formas: [seta([700, 420], [s.xm - 20, s.y0 - 6])], esperado: [{ alvo: "bloco:salvar" }] }; }),
    cena("B02", "Seta no vão entre dois botões", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); const s = botao(g, 760, 560, 170, 44, "Salvar", true), c = botao(g, 960, 560, 170, 44, "Cancelar"); return { alvos: { salvar: s, cancelar: c }, formas: [seta([945, 400], [945, 582])], esperado: [{ conflito: "alvo_parcial" }] }; }),
    cena("B03", "Seta para o vazio", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); botao(g, 60, 600, 170, 44, "Salvar", true); return { formas: [seta([700, 200], [900, 380])], esperado: [{ conflito: "sem_alvo" }] }; }),
    cena("B04", "Seta apontando para um círculo que já marca o botão", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); const s = botao(g, 200, 300, 190, 44, "Salvar", true); return { alvos: { salvar: s }, formas: [caixaF("circulo", s.x0 - 26, s.y0 - 14, s.x1 + 26, s.y1 + 16, 5), seta([620, 470], [460, 350])], esperado: [{ alvo: "bloco:salvar", tipo: "circulo" }, { alvo: "bloco:salvar", tipo: "seta" }] }; }),
    // ---- círculos, retângulos e destacador
    cena("C01", "Círculo em volta do valor da linha 2", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [caixaF("circulo", t.cols[2] + 2, t.L[1].y0 + 2, t.cols[3] - 30, t.L[1].y1 - 2)], esperado: [{ alvo: "T1.L2", coluna: 3, tipo: "circulo" }] }; }),
    cena("C02", "Círculo centrado na divisa 3 e 4", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}), y = t.L[2].y1; return { t, formas: [caixaF("circulo", t.cols[2] + 2, y - 20, t.cols[3] - 20, y + 20)], esperado: [{ conflito: "alvo_parcial", tipo: "circulo" }] }; }),
    cena("C03", "Círculo à mão no botão Salvar", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); const s = botao(g, 760, 560, 180, 44, "Salvar"), c = botao(g, 1000, 560, 180, 44, "Cancelar"); return { alvos: { salvar: s, cancelar: c }, formas: [voltaMao(s.xm, s.ym, 108, 38)], esperado: [{ alvo: "bloco:salvar", tipo: "circulo" }] }; }),
    cena("R01", "Retângulo nas linhas 2, 3 e 4", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [caixaF("retangulo", t.x + 6, t.L[1].y0 + 3, t.x + t.w - 6, t.L[3].y1 - 3)], esperado: [{ alvo: "T1.L2,T1.L3,T1.L4", tipo: "retangulo" }] }; }),
    cena("R02", "Retângulo que corta a linha 5 ao meio", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [caixaF("retangulo", t.x + 6, t.L[3].y0 + 3, t.x + t.w - 6, t.L[4].ym)], esperado: [{ conflito: "alvo_parcial", tipo: "retangulo" }] }; }),
    cena("D01", "Destacador na linha 5", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [desta(t.x + 10, t.cols[3], t.L[4].ym, 26)], esperado: [{ alvo: "T1.L5", tipo: "destacador" }] }; }),
    cena("D02", "Destacador entre as linhas 1 e 2", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [desta(t.x + 10, t.cols[3], t.L[0].y1, 26)], esperado: [{ conflito: "alvo_parcial", tipo: "destacador" }] }; }),
    cena("D03", "Destacador rosa numa célula", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [desta(t.cols[1] + 8, t.cols[1] + 120, t.L[3].ym, 24, "#ff4fa3")], esperado: [{ alvo: "T1.L4", coluna: 2, tipo: "destacador" }] }; }),
    // ---- textos associados e pedidos em conflito (só na camada: o conteúdo escrito num print não é lido)
    cena("X01", "Texto na cauda da seta certa", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1120, 230], [t.cols[4] - 30, t.L[0].ym]), seta([1120, 480], [t.cols[4] - 30, t.L[5].ym]), texto(1130, 486, "remover")], esperado: [{ alvo: "T1.L1", textos: [] }, { alvo: "T1.L6", textos: ["remover"] }] }; }, { soCamada: true }),
    cena("X02", "Texto a meio caminho de duas setas", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1100, 290], [t.cols[4] - 30, t.L[1].ym]), seta([1100, 370], [t.cols[4] - 30, t.L[4].ym]), texto(1110, 337, "corrigir", 20)], esperado: [{ alvo: "T1.L2" }, { alvo: "T1.L5" }, { conflito: "texto_dividido" }] }; }, { soCamada: true }),
    cena("X03", "Pedidos opostos na mesma linha", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1120, 200], [t.cols[4] - 30, t.L[2].ym - 4]), texto(1130, 196, "remover linha"), caixaF("retangulo", t.x + 6, t.L[2].y0 + 4, t.cols[1] - 40, t.L[2].y1 - 4), texto(t.x - 50, t.L[2].ym + 90, "manter")], esperado: [{ conflito: "pedidos_opostos" }] }; }, { soCamada: true }),
    cena("X04", "O texto diz linha 5, a seta está na linha 3", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1090, 420], [t.cols[4] - 30, t.L[2].ym]), texto(1060, 450, "apagar a linha 5", 20)], esperado: [{ conflito: "texto_diverge" }] }; }, { soCamada: true }),
    cena("X05", "Escrita à mão perto da seta (já no print)", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); return { t, formas: [seta([1080, 470], [t.cols[4] - 30, t.L[4].ym]), texto(1060, 505, "conferir valor", 20)], esperado: [{ alvo: "T1.L5" }], escrita: true }; }, { soPrint: true }),
    cena("N01", "Tela sem marcação: botões e selos coloridos não viram marca", HD, (g) => { pagina(g, ...HD, T1.titulo); const t = tabela(g, {}); botao(g, 60, 600, 180, 44, "Salvar", true); g.fillStyle = "#c62828"; g.fillRect(300, 600, 180, 44); g.fillStyle = "#fff"; g.fillText("Excluir", 350, 623); g.fillStyle = "#c62828"; g.font = `600 14px ${FONTE}`; g.fillText("Data inválida", 520, 623); return { t, formas: [], esperado: [] }; }, { soPrint: true }),
    cena("N02", "Campo em foco e caixa de erro com contorno colorido não viram marca", HD, (g) => { pagina(g, ...HD, "Cadastro de fornecedor"); g.fillStyle = "#fff"; g.fillRect(60, 200, 300, 40); g.strokeStyle = "#2f6bff"; g.lineWidth = 2; g.strokeRect(60, 200, 300, 40); g.fillStyle = "#0f1b33"; g.font = `400 15px ${FONTE}`; g.fillText("31/02/2027", 74, 221); g.fillStyle = "#fdecec"; g.fillRect(60, 280, 560, 70); g.strokeStyle = "#c62828"; g.lineWidth = 2; g.strokeRect(60, 280, 560, 70); g.fillStyle = "#a31515"; g.fillText("Erro 422: data inexistente no calendário", 80, 315); return { formas: [], esperado: [] }; }, { soPrint: true }),
  ];
  const api = { CENAS, tabela, pagina, botao, seta, caixaF, desta, texto, caneta, setaMao, voltaMao };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.CenasPrecisao = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
