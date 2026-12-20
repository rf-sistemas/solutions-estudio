/*
 * Service worker do Solutions Estúdio (SOL v12, Demanda 20, D7): SÓ recebe o print do "Compartilhar" do Android.
 * O manifest.webmanifest (raiz) declara o destino share_target "compartilhar". O Android manda o arquivo por POST;
 * aqui ele é guardado no cache do próprio navegador, na mesma chave que a captura do D6 lê
 * (aprovacao-visual/captura/compartilhado/<id>), e o Estúdio abre com ?compartilhado=<id>.
 * Não guarda páginas em cache, não intercepta nenhuma outra requisição, não fala com servidor nenhum.
 * Reversão: trocar este arquivo pelo sw-desligar.js (ver paineis/LEIA-ME.md) — ele se desregistra sozinho.
 */
const CACHE = "sol-compartilhado-v1";   // o mesmo nome que a captura do D6 lê
const LIMITE = 25 * 1024 * 1024;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "POST" || u.pathname !== new URL("compartilhar", self.registration.scope).pathname) return;   // todo o resto segue direto para a rede
  e.respondWith((async () => {
    let id = "", texto = "";
    try {
      const fd = await e.request.formData();
      const arq = fd.getAll("prints").find((f) => f && typeof f === "object" && /^image\//.test(f.type || ""));
      if (arq && arq.size <= LIMITE) {
        id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const c = await caches.open(CACHE);
        await c.put(new URL("aprovacao-visual/captura/compartilhado/" + id, self.registration.scope).href,
          new Response(arq, { headers: { "content-type": arq.type, "x-nome": encodeURIComponent(arq.name || "print") } }));
      }
      texto = ["titulo", "texto", "link"].map((k) => fd.get(k)).filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 2000);
    } catch (_) { /* o Estúdio avisa que o print não chegou */ }
    const destino = new URL("index.html", self.registration.scope);
    destino.searchParams.set("compartilhado", id || "erro");
    if (texto) destino.searchParams.set("texto", texto);
    return Response.redirect(destino.href, 303);
  })());
});
