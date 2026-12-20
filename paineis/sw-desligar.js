/* Reversão do service worker do Estúdio: copie este arquivo por cima de /sw.js e publique.
   Na próxima visita, cada navegador apaga o cache de prints e desregistra o service worker. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  try { await caches.delete("sol-compartilhado-v1"); } catch (_) {}
  await self.registration.unregister();
})()));
