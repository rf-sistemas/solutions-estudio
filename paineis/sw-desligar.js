/* Reversão do service worker do Estúdio (SOL v12/v13): copie este arquivo por cima de /sw.js e publique.
   Na próxima visita, cada navegador apaga o cache de prints, desregistra o service worker e recarrega as
   abas abertas do Estúdio, que passam a funcionar sem ele. Ver paineis/REVERSAO.md (R-1 do parecer do D5).
   Depois de umas duas semanas (aparelhos que voltaram ao Estúdio já se desligaram), o sw.js pode sair do site. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  try { await caches.delete("sol-compartilhado-v1"); } catch (_) {}
  await self.registration.unregister();
  try { (await self.clients.matchAll({ type: "window" })).forEach((c) => c.navigate(c.url).catch(() => {})); } catch (_) {}
})()));
