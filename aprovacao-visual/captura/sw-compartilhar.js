/*
 * Recebe o print COMPARTILHADO pelo Android (D6, Demanda nº 20, complemento da etapa 4).
 * No Galaxy Tab o navegador não captura a tela (o Chrome do Android não tem getDisplayMedia).
 * O caminho mais curto é: tirar o print (botões ou S Pen) → Compartilhar → "Solutions".
 * O manifest.webmanifest declara este destino (share_target); o Android manda o arquivo por POST,
 * este service worker guarda o arquivo no cache do próprio navegador e abre a captura já com ele.
 * Nada sai do aparelho aqui: não há servidor, rede, banco ou publicação.
 */
const CACHE = "sol-compartilhado-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "POST" || !u.pathname.endsWith("/compartilhar")) return;
  e.respondWith((async () => {
    let id = "", texto = "";
    try {
      const fd = await e.request.formData();
      const arq = fd.getAll("prints").find((f) => f && typeof f === "object" && /^image\//.test(f.type || ""));
      if (arq && arq.size <= 25 * 1024 * 1024) {
        id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const c = await caches.open(CACHE);
        await c.put(new URL("compartilhado/" + id, self.registration.scope).href,
          new Response(arq, { headers: { "content-type": arq.type, "x-nome": encodeURIComponent(arq.name || "print") } }));
      }
      texto = ["titulo", "texto", "link"].map((k) => fd.get(k)).filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 2000);
    } catch (_) { /* volta para a captura sem o arquivo: a página avisa */ }
    const destino = new URL("index.html", self.registration.scope);
    destino.searchParams.set("compartilhado", id || "erro");
    if (texto) destino.searchParams.set("texto", texto);
    return Response.redirect(destino.href, 303);
  })());
});
