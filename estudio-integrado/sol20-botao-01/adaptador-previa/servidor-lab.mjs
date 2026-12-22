// D8 · servidor do LABORATÓRIO (127.0.0.1, porta livre) para a tela do D7 com o adaptador de leitura do D8:
//   /alteracoes-maestro/*  → arquivos do D7 @83f6ccd, extraídos do commit e conferidos pelo blob (alheios-d7.mjs), sem alteração
//   /d8/*                  → adaptador do navegador, conferência do vínculo e a página integracao-d8.html
//   /maestro/leitura?demanda=X → leitura ALTERACAO-MAESTRO/1 montada pelo adaptador (somente GET; não há rota de decisão)
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { extrairD7 } from "./alheios-d7.mjs";
const AQUI = dirname(fileURLToPath(import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
/** decisoes = { fluxo, d4 }: liga o laboratório de DECISÃO (POST /maestro/decisoes e a passkey fictícia); sem ele, só GET (somente leitura) */
export async function iniciarServidor({ adaptador, alterar = null, decisoes = null }) {
  const d7 = extrairD7(), leituras = [], enviadas = [];
  const srv = createServer(async (q, r) => {
    const u = new URL(q.url, "http://lab"), cam = normalize(decodeURIComponent(u.pathname));
    const json = (st, x) => { r.writeHead(st, { "content-type": TIPOS[".json"], "cache-control": "no-store" }); r.end(JSON.stringify(x)); };
    // laboratório de DECISÃO (só com fluxo + porta do D4): a rota do D8 relê tudo (fluxo.decidir) e leva o envio da tela à Central do D4
    if (q.method === "POST" && decisoes && (cam === "/maestro/decisoes" || cam === "/lab/passkey")) {
      let b; try { let t = ""; for await (const x of q) t += x; b = JSON.parse(t); } catch { return json(400, { erro: "JSON inválido" }); }
      if (cam === "/lab/passkey") return json(200, { assinatura: decisoes.d4.assinar(String(b.corpo || "")), aviso: "passkey FICTÍCIA de laboratório (chave de teste do D4)" });
      const c = b.corpo || {}, x = await decisoes.fluxo.decidir({ demanda: String(b.demanda || ""), tipo: c.tipo, corpo: c, texto: c.texto, valores: c.valores });
      enviadas.push({ demanda: b.demanda, tipo: c.tipo, ok: x.ok, motivo: x.motivo }); return json(x.ok ? 200 : 409, x.ok ? { ok: true, decisao: x.decisao?.prova } : { erro: x.motivo });
    }
    if (q.method !== "GET") { r.writeHead(405); return r.end(); }
    if (decisoes && cam === "/d4/cliente/decisao-cliente.mjs") { r.writeHead(200, { "content-type": TIPOS[".js"] }); return r.end(readFileSync(join(process.env.D4_RAIZ, "decisao-segura-d4/cliente/decisao-cliente.mjs"))); }
    if (cam === "/favicon.ico") { r.writeHead(204); return r.end(); }
    if (cam === "/maestro/leitura") {
      const cod = u.searchParams.get("demanda") || "";
      try { let l = await adaptador.ler(cod); if (alterar) l = await alterar(l, cod); leituras.push({ demanda: cod, ok: true }); r.writeHead(200, { "content-type": TIPOS[".json"], "cache-control": "no-store" }); return r.end(JSON.stringify(l)); }
      catch (e) { leituras.push({ demanda: cod, ok: false, erro: e.message }); r.writeHead(409, { "content-type": TIPOS[".json"] }); return r.end(JSON.stringify({ erro: e.message })); }
    }
    const raiz = cam.startsWith("/alteracoes-maestro/") || cam === "/marca/simbolo.png" ? d7 : cam.startsWith("/d8/") ? AQUI : null, f = raiz && join(raiz, cam.replace(/^\/d8\//, "/"));
    if (!f || !f.startsWith(raiz) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return { base, pagina: (demanda, { decidir = false } = {}) => `${base}/d8/integracao-d8.html?demanda=${encodeURIComponent(demanda)}${decidir ? "&decidir=1" : ""}`, leituras, enviadas, set alterar(f) { alterar = f; }, fechar: () => new Promise((ok) => srv.close(ok)) };
}
