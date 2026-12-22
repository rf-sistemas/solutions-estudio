// D7 · prévia da "Joana rápida" para o Galaxy Tab (21/12/2026). NÃO é o Estúdio publicado e NÃO fala com a Joana.
//   node testes/joana-rapida/gerar-previa.mjs <saida>
// <saida>/ = pacote do gerador do D7 (paineis/gerar-previa.mjs --pacote, com o index.html deste ramo) + um SIMULADOR, só nesta prévia:
//   - da rota do D4 (GET /estudio-joana/estudio/v1/pedidos[/{protocolo}?desde=N]) — a cadeia com o pedido e, depois, a resposta definitiva;
//   - do Supabase Realtime (window.supabase falso): linhas de joana_memoria.rascunhos no formato do contrato do D1 (5b5eea1).
// O código que mostra a resposta e MEDE o tempo é o do ramo (paineis/estudio-joana-rapida.js + componente do D5), sem alteração:
// o simulador só liga SOL_PREVIA_JOANA_RAPIDA, que o módulo aceita apenas em modo demonstração.
// Os tempos são do relógio de verdade; a medição na tela é a que o tablet faz. Os textos "da Joana" são EXEMPLOS marcados.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync, copyFileSync, cpSync } from "node:fs";
import { join, dirname } from "node:path";

const saida = process.argv[2];
if (!saida) { console.error("uso: node testes/joana-rapida/gerar-previa.mjs <saida>"); process.exit(2); }
const RAIZ = join(dirname(new URL(import.meta.url).pathname), "..", "..");
const commit = execFileSync("git", ["-C", RAIZ, "rev-parse", "--short", "HEAD"]).toString().trim();
const versao = (readFileSync(join(RAIZ, "index.html"), "utf8").match(/<meta name="rf-versao" content="(\d+)">/) || [, "?"])[1];
rmSync(saida, { recursive: true, force: true });
execFileSync("node", [join(RAIZ, "paineis/gerar-previa.mjs"), "--pacote", saida], { stdio: "inherit" });
// pastas que o Estúdio carrega sob demanda (monitoramento D1–D8, demandas, cliente do D4 usado pelo encaixe)
for (const d of ["aprovacao-visual/acompanhamento", "aprovacao-visual/comunicacao", "aprovacao-visual/demandas", "joana-estudio-d4/nucleo", "joana-estudio-d4/adaptador"])
  if (existsSync(join(RAIZ, d))) cpSync(join(RAIZ, d), join(saida, d), { recursive: true, filter: (f) => !/\/(saidas|node_modules)(\/|$)/.test(f.slice(RAIZ.length)) });
// o --pacote do D7 não copia todos os scripts que o index.html chama (CJ-3 do D5; não mexido para não quebrar as prévias do D5):
// copia os que faltarem, sem mudar nada, para a prévia rodar como o index deste ramo
for (const [, cam] of readFileSync(join(saida, "index.html"), "utf8").matchAll(/(?:src|href)="((?:paineis|estudio-integrado|joana-estudio-d4)\/[^"?#]+)"/g)) {
  if (existsSync(join(saida, cam)) || !existsSync(join(RAIZ, cam))) continue;
  mkdirSync(dirname(join(saida, cam)), { recursive: true }); copyFileSync(join(RAIZ, cam), join(saida, cam)); }

const SIM = String.raw`
<script>
/* PRÉVIA D7 (simulação). Nada é gravado, nada vai ao Motor, nada vai à Joana. */
(function () {
  window.SOL_PREVIA_JOANA_RAPIDA = true;
  // cenários: [segundos depois do Enviar, linha de joana_memoria.rascunhos]. "resposta" = quando a resposta_joana definitiva entra na cadeia do D4.
  const CEN = {
    rapida:   { nome: "Joana integral (≈0,9 s, como o ensaio)", linhas: [[0.30, { texto: "" }], [0.45, { frac: 0.3 }], [0.60, { frac: 0.65 }], [0.75, { frac: 1 }], [0.80, { final: true }]], resposta: 0.85 },
    longa:    { nome: "Resposta longa (≈4 s)", linhas: [[0.4, { texto: "" }], [1.2, { frac: 0.2 }], [2, { frac: 0.45 }], [2.8, { frac: 0.7 }], [3.6, { frac: 1 }], [3.7, { final: true }]], resposta: 3.8 },
    semrt:    { nome: "Sem Realtime (só a leitura da rota, 8 s)", linhas: [], resposta: 8 },
    erro:     { nome: "Falha gravada pela função", linhas: [[0.4, { texto: "" }], [1.5, { erro: "limite diário atingido (exemplo)" }]], resposta: null },
    desligada:{ nome: "Joana integral desligada (sem linha)", linhas: [], resposta: null },
  };
  const RESP = "(exemplo da prévia) **Combinado.** Registrei o ajuste do CRP para o D1 e pedi a revisão ao D3. Aviso aqui quando a prévia estiver pronta para a sua aprovação.";
  let cenario = "rapida";
  const pedidos = {};   // protocolo → { projeto, t0, cen, texto, s (seq da mensagem; única em todos os protocolos, como no D4) }
  // conversa anterior de EXEMPLO (22/12): o histórico que volta ao abrir o projeto, com nome, anexo e formatação
  const RESP_EX = "**Resultado (exemplo):**  \nNa tela “**Aprovações pendentes**”, a coluna **Situação** ficou em **“Aguardando”**.\n\n**O que pode estar causando:**\n- **Fluxo**: o item não muda depois da ação.\n- **Regra**: a conferência ainda não terminou.\n\n**Próximo passo:** diga qual tela conferir primeiro.";
  const HIST = [["Joana, o que falta para a prévia?", null, "(exemplo) Falta a validação no **tablet** e no **notebook**."], ["Joana, veja o print.", [{ nome: "print-exemplo.png", tipo: "image/png" }], "(exemplo) Recebi **1 imagem**. O botão **Salvar** está à direita."], ["Qual é o erro desta tela?", null, RESP_EX]];
  if (new URLSearchParams(location.search).get("historico") === "0") HIST.length = 0;   // testes da resposta progressiva: conversa vazia
  HIST.forEach(([texto, anexos, resp], i) => { pedidos["DEM-20261221-HIST000" + (i + 1)] = { projeto: "mr", t0: Date.now() - (3 - i) * 3600e3, cen: "rapida", texto, anexos, resp, s: 1 + i * 2 }; });
  const dt = (p) => (Date.now() - p.t0) / 1000;
  function cadeia(prot) {
    const p = pedidos[prot], ev = [{ seq: p.s, tipo: "pedido", autor: "solicitante", por: "Renato", texto: p.texto, em: new Date(p.t0).toISOString(), ...(p.anexos ? { anexos: p.anexos } : {}) }];
    const c = CEN[p.cen];
    if (c.resposta != null && dt(p) >= c.resposta) ev.push({ seq: p.s + 1, tipo: "resposta_joana", autor: "joana", por: "joana_integral", texto: p.resp || RESP, em: new Date(p.t0 + c.resposta * 1000).toISOString() });
    return ev;
  }
  const json = (o, status = 200) => new Promise((ok) => setTimeout(() => ok(new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } })), 40));
  const fetchReal = window.fetch.bind(window);
  window.fetch = function (u, o) {
    const url = String(u && u.url || u), m = url.match(/\/estudio-joana\/estudio\/v1\/pedidos(\/([^?]+))?(\?.*)?$/);
    if (!m) return fetchReal(u, o);
    const prot = m[2] && decodeURIComponent(m[2]);
    if (prot) { if (!pedidos[prot]) return json({ erro: "não encontrado" }, 404);
      const desde = Number(new URL(url, location.href).searchParams.get("desde") || 0);
      return json({ situacao: "em_conversa", eventos: cadeia(prot).filter((e) => e.seq > desde) }); }
    const projeto = new URL(url, location.href).searchParams.get("projeto");
    return json({ pedidos: Object.entries(pedidos).filter(([, p]) => !projeto || p.projeto === projeto).map(([k, p]) => ({ protocolo: k, projeto: p.projeto, criado_em: new Date(p.t0).toISOString(), situacao: "em_conversa" })) });
  };
  // Realtime falso: o canal "joana-<protocolo>" entrega as linhas do cenário no tempo do cenário (como o D1 grava)
  window.supabase = { createClient: () => ({ realtime: { setAuth: async () => {} }, removeChannel: (c) => { c && c.parar && c.parar(); },
    channel: (nome) => { const c = { nome, ts: [], on(t, cfg, cb) { c.cfg = cfg; c.cb = cb; return c; }, parar() { c.ts.forEach(clearTimeout); },
      subscribe(st) { setTimeout(() => st && st("SUBSCRIBED"), 60);
        const prot = String(c.cfg.filter).replace("protocolo=eq.", ""), p = pedidos[prot]; if (!p || p.resp) return c;
        for (const [s, l] of CEN[p.cen].linhas) c.ts.push(setTimeout(() => {
          const r = { protocolo: prot, seq_origem: p.s, solicitante: "demo", texto: l.frac != null ? RESP.slice(0, Math.round(RESP.length * l.frac)) : (l.texto || ""), final: !!l.final, erro: l.erro || null, atualizado_em: new Date().toISOString() };
          if (l.final) r.texto = RESP;
          c.cb({ eventType: "UPDATE", new: r });
        }, Math.max(0, p.t0 + s * 1000 - Date.now())));
        return c; } }; return c; } }) };
  window.joanaAqui = () => true;
  try { IAS.find((x) => x.id === "joana").ok = true; const s = document.getElementById("tIa"); if (s) s.innerHTML = opcoesIa(); } catch (_) {}
  let n = 0, seq = HIST.length * 2 - 1;
  function enviar(e) {
    if (!(window.EstudioDia && EstudioDia.estado().destino === "joana")) return;
    const t = document.getElementById("txt").value.trim(); if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const prot = "DEM-20261221-PREV" + String(++n).padStart(4, "0");
    pedidos[prot] = { projeto: E.projeto.id, t0: Date.now(), cen: cenario, texto: t, s: (seq += 2), ...(E.pendentes.length ? { anexos: E.pendentes.map((x) => ({ nome: x.f.name, tipo: x.f.type })) } : {}) };
    const fs = E.pendentes.map((x) => x.f), b = bolha("cliente", t + (fs.length ? "\n\nAnexos: " + fs.map((f) => f.name).join("; ") : "")); b.textoEnviado = t; b.dataset.protocolo = prot;
    if (window.EstudioCaixa) EstudioCaixa.enviado(E.projeto.id, t, fs); else document.getElementById("txt").value = "";
    bolha("motor", "Registrado para a Joana com o protocolo " + prot + ". Ela responde por aqui; nada foi enviado ao Motor.", { cls: "registro-joana" });   // como o index.html (oculta)
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#btEnv")) enviar(e); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && e.target && e.target.id === "txt") enviar(e); }, true);
  const sel = document.createElement("label"); sel.id = "d7Cenario";
  sel.style.cssText = "position:fixed;left:8px;bottom:30px;max-width:250px;flex-wrap:wrap;z-index:210;background:#fff;border:1px solid #dbe3f2;border-radius:12px;padding:4px 8px;font:600 12px Segoe UI,Arial;color:#5a6b8c;box-shadow:0 4px 14px rgba(6,20,51,.12);display:flex;gap:6px;align-items:center";
  sel.innerHTML = "<span>Simulação · próxima resposta</span><select style='min-height:36px;max-width:234px;border-radius:10px;border:1.5px solid #dbe3f2;font:inherit;color:#0b1f4d'>" + Object.entries(CEN).map(([k, c]) => "<option value='" + k + "'>" + c.nome + "</option>").join("") + "</select>";
  const caixa = sel.querySelector("select"); caixa.onchange = () => { cenario = caixa.value; };
  document.body.appendChild(sel);
  const st = document.createElement("style"); st.textContent = "@media (max-width:1000px){#d7Cenario{bottom:auto!important;top:116px!important;left:80px!important;max-width:200px!important;padding:2px 4px!important}#d7Cenario span{display:none}#d7Cenario select{max-width:190px!important}}@media (max-width:760px){#d7Cenario{top:auto!important;bottom:122px!important;left:auto!important;right:6px!important}}"; document.head.appendChild(st);
  window.D7Previa = { cenario: (k) => { cenario = k; caixa.value = k; }, pedidos, CEN };
  // entra em modo demonstração e abre o projeto MR, como na prévia do D5
  setTimeout(() => { try { if (!E.projeto) { const d = document.getElementById("lDemo"); d && d.click(); } } catch (_) {}
    setTimeout(() => { try { EstudioDia.atualizar(); } catch (_) {}
      // o modo demonstração pode ter aberto o projeto antes deste simulador: reabre, para o histórico de exemplo entrar
      try { EstudioConversa.desligar(); EstudioConversa.iniciar({ fontes: EstudioJoanaRapida.fontes() }); document.querySelector('#listaProj [data-p="mr"]').click(); } catch (_) {}
      setTimeout(() => { window.D7Previa.pronto = true; }, 600); }, 400); }, 300);
})();
</script>`;
const ETQ = `<div id="d7Etiqueta" style="position:fixed;right:6px;bottom:6px;z-index:200;opacity:.92;background:#b45309;color:#fff;font:700 11px/1 Segoe UI,Arial;padding:5px 10px;border-radius:10px;pointer-events:none;letter-spacing:.04em">PRÉVIA D7 · SIMULAÇÃO · Histórico da Joana · SOL v${versao} (${commit}) · nada é enviado</div><style>@media (max-width:760px){#d7Etiqueta{bottom:118px!important}}</style>`;
const f = join(saida, "index.html");
let h = readFileSync(f, "utf8");
h = h.replace(/setTimeout\(\(\) => window\.aviso && aviso\("Prévia da SOL[^]*?\), 400\);/, "");
h = h.replace("</body>", ETQ + "\n" + SIM + "\n</body>");
h = h.replace(/<title>[^<]*<\/title>/, `<title>SOL v${versao} · Histórico da conversa com a Joana (prévia D7, simulação)</title>`);
writeFileSync(f, h);
console.log("prévia: " + f + " (SOL v" + versao + " " + commit + ")");
