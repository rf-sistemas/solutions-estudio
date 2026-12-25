/* D8 · recebe os avisos da vigia no tablet com o Estúdio fechado (LABORATÓRIO). Só esta pasta: o sw.js do Estúdio (D7) não muda e os dois convivem.
 * Não guarda páginas nem intercepta requisição. Volta: avisos-vigia.js chama unregister() ao desligar neste aparelho. */
const ESTUDIO = new URL("../../index.html", self.location.href), RAIZ = new URL("./", ESTUDIO).href;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
const janelas = async () => (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter((c) => c.url.startsWith(RAIZ));
/** o Estúdio aberto e à vista mostra o aviso na própria tela? Só ele responde; sem resposta em 1 s, sai a notificação */
const mostrou = (c, a) => new Promise((ok) => { const m = new MessageChannel(); m.port1.onmessage = (e) => ok(e.data === "mostrado"); setTimeout(() => ok(false), 1000); c.postMessage({ de: "avisos-vigia", aviso: a }, [m.port2]); });
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let a = null; try { a = e.data.json(); } catch (_) { /* fora do formato: ainda assim avisa, sem inventar o conteúdo */ }
  if (!a || a.v !== 1 || typeof a.titulo !== "string") a = { id: 0, etapa: 0, lembrete: 0, titulo: "Aviso da vigia", texto: "Abra o Estúdio para ver.", grave: false };
  const vistas = (await janelas()).filter((c) => c.visibilityState === "visible");
  if ((await Promise.all(vistas.map((c) => mostrou(c, a)))).some(Boolean)) return;
  const tag = "vigia-" + a.id, marca = [a.id, a.etapa, a.lembrete].join(":");
  const repetido = (await self.registration.getNotifications({ tag })).some((n) => n.data && n.data.marca === marca);   // o mesmo envio chegou de novo: não toca outra vez
  await self.registration.showNotification((a.lembrete ? "Lembrete: " : "") + a.titulo, { body: String(a.texto || ""), tag, renotify: !repetido && !!a.grave, silent: repetido || !a.grave,
    requireInteraction: !!a.grave, icon: new URL("aprovacao-visual/captura/icones/icone-192.png", RAIZ).href, lang: "pt-BR", data: { marca } });
})()));
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil((async () => {
  const c = (await janelas())[0]; if (c) { c.postMessage({ de: "avisos-vigia", abrir: true }); return c.focus(); }
  return self.clients.openWindow(ESTUDIO.href + "?avisos=vigia"); })()); });
