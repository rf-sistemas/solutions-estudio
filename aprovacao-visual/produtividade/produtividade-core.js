/* D6 · Demanda nº 20, etapa 7 — produtividade no tablet (Galaxy Tab + S Pen) e no notebook (Dell 2 em 1). PRÉVIA ISOLADA.
 * Regras puras (sem tela), testáveis no Node: atalhos personalizáveis, rejeição de palma, toques de 2 e 3 dedos,
 * navegação entre observações numeradas, enquadramento de uma observação e o relatório visual consolidado.
 * A tela que usa estas regras é produtividade-marcacao.js (só liga com ?produtividade=1 na marcação do D6).
 */
(function (raiz) {
  "use strict";

  // ---------- 3. atalhos personalizáveis ----------
  const ACOES = [
    { id: "caneta", rotulo: "Caneta" }, { id: "seta", rotulo: "Seta" }, { id: "retangulo", rotulo: "Retângulo" }, { id: "circulo", rotulo: "Círculo" },
    { id: "texto", rotulo: "Texto" }, { id: "borracha", rotulo: "Borracha" }, { id: "mao", rotulo: "Mover (mão)" },
    { id: "lupa", rotulo: "Lupa liga/desliga" }, { id: "proxima", rotulo: "Próxima observação" }, { id: "anterior", rotulo: "Observação anterior" },
    { id: "anotar", rotulo: "Anotar a observação em foco" },
  ];
  // os atalhos de fábrica são os que a marcação já tinha (p a r c t e h) + os novos
  const PADRAO = Object.freeze({ caneta: "p", seta: "a", retangulo: "r", circulo: "c", texto: "t", borracha: "e", mao: "h", lupa: "l", proxima: "n", anterior: "b", anotar: "o" });
  // teclas que a marcação já usa para outras coisas (não podem virar atalho de ferramenta)
  const RESERVADAS = ["m", "f", "v", "0", "1", "2", "3", "+", "=", "-", " ", "escape", "enter", "tab", "z", "y"];
  const normal = (k) => String(k || "").toLowerCase();
  /** Confere um mapa {acao: tecla}: uma letra ou algarismo, sem repetir e sem tecla reservada. Devolve {ok, erros, mapa}. */
  function validarAtalhos(mapa) {
    const erros = [], usadas = {}, out = {};
    for (const a of ACOES) {
      const k = normal(mapa && mapa[a.id] != null ? mapa[a.id] : PADRAO[a.id]);
      if (k === "") { out[a.id] = ""; continue; }   // sem atalho é permitido
      if (!/^[a-z0-9]$/.test(k)) erros.push({ acao: a.id, motivo: `“${k}” não serve: use uma letra ou um algarismo` });
      else if (RESERVADAS.includes(k)) erros.push({ acao: a.id, motivo: `“${k.toUpperCase()}” já é usada pela marcação` });
      else if (usadas[k]) erros.push({ acao: a.id, motivo: `“${k.toUpperCase()}” já está em ${ACOES.find((x) => x.id === usadas[k]).rotulo}` });
      usadas[k] = usadas[k] || a.id; out[a.id] = k;
    }
    return { ok: !erros.length, erros, mapa: out };
  }
  const acaoDaTecla = (mapa, tecla) => { const k = normal(tecla); return k ? Object.keys(mapa).find((a) => mapa[a] === k) || null : null; };

  // ---------- 2. rejeição de palma ----------
  // Regras (somam às que a marcação já tinha: depois da S Pen o dedo não desenha, só move):
  //  a) caneta encostada ou pairando: nenhum toque conta (nem para mover);
  //  b) até JANELA_MS depois da caneta subir ou sair de perto, também não;
  //  c) contato largo (lado da mão) é palma, quando já houve caneta nesta tela;
  //  d) a caneta sempre ganha: se a palma chegou antes e começou a mover a tela, a caneta cancela isso e desenha.
  const PALMA = Object.freeze({ JANELA_MS: 600, LARGURA_PX: 30, AREA_PX2: 700 });
  function classificarToque(t, e) {
    if (!t || t.tipo !== "touch") return "aceitar";
    if (e.canetaEncostada || e.canetaPerto) return "palma";
    if (e.ultimaCaneta && t.em - e.ultimaCaneta < PALMA.JANELA_MS) return "palma";
    const w = +t.largura || 0, h = +t.altura || 0;
    if (e.penVista && (w >= PALMA.LARGURA_PX || h >= PALMA.LARGURA_PX || w * h >= PALMA.AREA_PX2)) return "palma";
    return "aceitar";
  }

  // ---------- 1 e 4. toques de 2 e 3 dedos ----------
  // Toque rápido (até 280 ms, quase sem mexer) com 2 dedos = desfazer; com 3 dedos = refazer. Pinça (dedos que se afastam
  // ou andam) continua sendo zoom e movimento, como já era.
  const GESTO = Object.freeze({ MAX_MS: 280, MAX_MOVE_PX: 14 });
  function criarGestos() {
    let ativos = new Map(), pico = 0, ini = 0, mexeu = false;
    return {
      descer(id, x, y, em) { if (!ativos.size) { pico = 0; ini = em; mexeu = false; } ativos.set(id, { x0: x, y0: y }); pico = Math.max(pico, ativos.size); },
      mover(id, x, y) { const a = ativos.get(id); if (a && Math.hypot(x - a.x0, y - a.y0) > GESTO.MAX_MOVE_PX) mexeu = true; },
      /** devolve "desfazer" | "refazer" | null quando o último dedo sobe */
      subir(id, em) {
        if (!ativos.delete(id) || ativos.size) return null;
        if (mexeu || em - ini > GESTO.MAX_MS) return null;
        return pico === 2 ? "desfazer" : pico === 3 ? "refazer" : null;
      },
      cancelar() { ativos.clear(); mexeu = true; },
      get dedos() { return ativos.size; },
    };
  }

  // ---------- 8. navegação entre observações ----------
  function passo(total, atual, delta) {
    if (!total) return 0;
    if (!atual || atual < 1 || atual > total) return delta < 0 ? total : 1;
    return ((atual - 1 + delta) % total + total) % total + 1;   // dá a volta: depois da última vem a 1
  }
  /** vista {z,x,y} que mostra a caixa da observação no centro, ocupando ~45% da tela (sem passar de 4×) */
  function enquadrar(cx, larg, alt, { margem = 24, ocupa = 0.45, zMax = 4, zMin = 0.05 } = {}) {
    const w = Math.max(8, cx.x1 - cx.x0), h = Math.max(8, cx.y1 - cx.y0);
    const z = Math.max(zMin, Math.min(zMax, Math.min((larg - margem * 2) * ocupa / w, (alt - margem * 2) * ocupa / h)));
    const mx = (cx.x0 + cx.x1) / 2, my = (cx.y0 + cx.y1) / 2;
    return { z, x: larg / 2 - mx * z, y: alt / 2 - my * z };
  }

  // ---------- 5. lupa ----------
  /** retângulo de origem (px da tela) e posição da lupa: fica acima e à esquerda do ponto (a mão não cobre); vira se não couber */
  function posicaoLupa(px, py, larg, alt, { tam = 160, aumento = 3, folga = 28 } = {}) {
    const lado = tam / aumento;
    let x = px - tam - folga, y = py - tam - folga;
    if (x < 4) x = px + folga; if (y < 4) y = py + folga;
    x = Math.min(Math.max(4, x), Math.max(4, larg - tam - 4)); y = Math.min(Math.max(4, y), Math.max(4, alt - tam - 4));
    return { x, y, tam, origem: { x: px - lado / 2, y: py - lado / 2, w: lado, h: lado } };
  }

  // ---------- 9. relatório visual consolidado ----------
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ROT_TIPO = { caneta: "Traço", seta: "Seta", retangulo: "Retângulo", circulo: "Círculo", texto: "Texto" };
  const ROT_EST = { em_revisao: "Em revisão", aprovada: "Aprovada (visual)", ajustes_solicitados: "Ajustes solicitados", rejeitada: "Rejeitada" };
  const ROT_DEC = { aprovar: "Aprovada", solicitar_ajustes: "Ajustes solicitados", rejeitar: "Rejeitada" };
  const imgOk = (d) => /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(String(d || ""));
  const audOk = (d) => /^data:audio\/[a-z0-9.+-]+(;[^,;]*)*;base64,[A-Za-z0-9+/=]+$/i.test(String(d || ""));
  /**
   * dados = { revisao: {id, titulo, projeto, estado, decisoes, registro}, cadeia: {ok, quebra}, pessoas: {id: nome}, gerado_em, demonstracao,
   *           versoes: [{ id, rotulo, papel, hash, imagem_marcada (data URL), observacoes: [{ n, tipo, cor, recorte (data URL), texto,
   *                       anotacoes: [{ autor, texto, audio:{dados, duracao, hash}, criado_em }] }] }] }
   * Um arquivo HTML só, sem nada externo: imprime e abre em qualquer aparelho. Nunca autoriza publicação.
   */
  function relatorioHtml(d) {
    const nome = (u) => esc((d.pessoas && d.pessoas[u]) || u || "—");
    const hora = (iso) => { try { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (_) { return esc(iso); } };
    const total = d.versoes.reduce((s, v) => s + v.observacoes.length, 0), anot = d.versoes.reduce((s, v) => s + v.observacoes.reduce((t, o) => t + o.anotacoes.length, 0), 0);
    const obs = (o) => `<article class="obs"><div class="n" style="background:${/^#[0-9a-f]{3,8}$/i.test(o.cor || "") ? o.cor : "#2f6bff"}">${+o.n}</div>
      <div class="corpo"><h4>Observação ${+o.n} · ${esc(ROT_TIPO[o.tipo] || o.tipo)}${o.texto ? ` · “${esc(o.texto)}”` : ""}</h4>
      ${imgOk(o.recorte) ? `<img class="rec" src="${o.recorte}" alt="recorte da observação ${+o.n}">` : ""}
      ${o.anotacoes.length ? o.anotacoes.map((a) => `<div class="an"><b>${nome(a.autor)}</b> <small>${hora(a.criado_em)}</small>${a.texto ? `<p>${esc(a.texto)}</p>` : ""}${a.audio && audOk(a.audio.dados) ? `<audio controls src="${a.audio.dados}"></audio><small> ${+a.audio.duracao || ""} s · ${esc(a.audio.hash)}</small>` : ""}</div>`).join("") : `<p class="sem">Sem comentário nem áudio.</p>`}</div></article>`;
    const ver = (v) => `<section class="ver"><h3>${esc(v.rotulo)} <span class="selo ${v.papel === "proposta" ? "p" : ""}">${v.papel === "proposta" ? "proposta" : "versão atual"}</span></h3>
      <div class="hash">${esc(v.id)} · original ${esc(v.hash)}</div>
      ${imgOk(v.imagem_marcada) ? `<img class="tela" src="${v.imagem_marcada}" alt="${esc(v.rotulo)} com as observações numeradas">` : ""}
      ${v.observacoes.length ? v.observacoes.map(obs).join("") : `<p class="sem">Nenhuma marcação nesta versão.</p>`}</section>`;
    const rv = d.revisao;
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório visual · ${esc(rv.id)}</title>
<style>body{font-family:Segoe UI,Roboto,Arial,sans-serif;color:#0f1b33;margin:0;background:#f3f6fb}header{background:#0a2a6b;color:#fff;padding:18px 24px}header h1{margin:0;font-size:20px}header p{margin:4px 0 0;opacity:.85;font-size:13px}
main{max-width:980px;margin:0 auto;padding:16px}.res{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 16px}.res div{background:#fff;border:1px solid #d6deec;border-radius:10px;padding:10px 14px;font-size:13px}.res b{display:block;font-size:20px;color:#2f6bff}
.ver{background:#fff;border:1px solid #d6deec;border-radius:12px;padding:14px 16px;margin:0 0 16px;break-inside:avoid-page}.ver h3{margin:0 0 4px;font-size:16px}.selo{font-size:11px;background:#eef2fa;border-radius:20px;padding:2px 8px;font-weight:600}.selo.p{background:#e6efff;color:#2f6bff}
.hash{font:11px/1.4 ui-monospace,Consolas,monospace;color:#5b6b8c;word-break:break-all;margin-bottom:8px}.tela{max-width:100%;border:1px solid #d6deec;border-radius:8px;display:block;margin:6px 0 12px}
.obs{display:flex;gap:12px;border-top:1px solid #eef2fa;padding:10px 0;break-inside:avoid}.n{flex:0 0 30px;height:30px;border-radius:50%;color:#fff;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px #fff,0 0 0 3px #0a2a6b}
.corpo{flex:1;min-width:0}.corpo h4{margin:2px 0 6px;font-size:14px}.rec{max-width:320px;max-height:220px;border:1px solid #d6deec;border-radius:6px;display:block;margin-bottom:6px}.an{background:#f7f9fd;border-radius:8px;padding:6px 10px;margin:4px 0;font-size:13px}.an p{margin:4px 0}.an audio{width:100%;max-width:320px;height:34px}
.sem{color:#5b6b8c;font-size:13px}.dec li,.cad{font-size:13px}.pub{background:#fff4e5;border:1px solid #f5c26b;border-radius:10px;padding:10px 14px;font-size:13px;margin:12px 0}
@media print{body{background:#fff}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}.n{-webkit-print-color-adjust:exact;print-color-adjust:exact}audio{display:none}}</style></head><body>
<header><h1>Relatório visual consolidado · ${esc(rv.titulo)}</h1><p>${esc(rv.id)}${rv.projeto ? " · projeto " + esc(rv.projeto) : ""} · gerado em ${hora(d.gerado_em)}${d.demonstracao ? " · demonstração com dados fictícios" : ""}</p></header>
<main><div class="res"><div><b>${d.versoes.length}</b>versões</div><div><b>${total}</b>observações numeradas</div><div><b>${anot}</b>comentários e áudios</div><div><b>${esc(ROT_EST[rv.estado] || rv.estado)}</b>situação</div></div>
${d.versoes.map(ver).join("")}
<section class="ver"><h3>Decisões</h3>${(rv.decisoes || []).length ? `<ul class="dec">${rv.decisoes.map((x) => `<li><b>${esc(ROT_DEC[x.decisao] || x.decisao)}</b> por ${nome(x.por)} em ${hora(x.em)}${x.nota ? ` — ${esc(x.nota)}` : ""} <span class="hash">(${esc(x.hash_versao || "")})</span></li>`).join("")}</ul>` : `<p class="sem">Nenhuma decisão ainda.</p>`}
<p class="cad">Histórico: ${(rv.registro || []).length} eventos · cadeia ${d.cadeia && d.cadeia.ok ? "íntegra" : "QUEBRADA no evento " + esc(d.cadeia && d.cadeia.quebra)}.</p></section>
<div class="pub">Este relatório registra a revisão visual. Não autoriza publicação, implantação nem merge (publicacao_autorizada: false).</div></main></body></html>`;
  }

  const api = { ACOES, PADRAO, RESERVADAS, validarAtalhos, acaoDaTecla, PALMA, classificarToque, GESTO, criarGestos, passo, enquadrar, posicaoLupa, relatorioHtml };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.ProdutividadeD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
