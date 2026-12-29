// Keeps Chronicles Unwritten on the device, so it opens with no connection.
// Updating the game only takes a new index.html: this file looks for one whenever there is a connection, and has it ready for the next start.
const DRAWER = 'chronicles', FILES = ['index.html', 'manifest.json', 'icon.png'], HOME = self.registration.scope;

const whole = t => t.includes('Chronicles Unwritten') && t.trimEnd().endsWith('</html>'); // never put half a page, or somebody else's, in the drawer
const plain = async r => new Response(await r.blob(), { status: 200, headers: { 'Content-Type': r.headers.get('Content-Type') || 'text/html; charset=utf-8' } });

async function put(drawer, name) {
  const r = await fetch(new URL(name, HOME), { cache: 'no-cache' });
  if (!r.ok) throw new Error(name + ' ' + r.status);
  if (name === 'index.html') {
    const t = await r.clone().text(); if (!whole(t)) throw new Error('index.html is not the game');
    const old = await drawer.match(name); if (old && await old.text() === t) return false;
    await drawer.put(name, await plain(r)); return !!old;
  }
  await drawer.put(name, await plain(r)); return false;
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const drawer = await caches.open(DRAWER);
  await put(drawer, 'index.html'); // the game itself must be there; the icon can wait
  await Promise.allSettled(FILES.slice(1).map(f => put(drawer, f)));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

let news = false; // a newer one has come since this page was handed out
async function look() {
  try {
    if (await put(await caches.open(DRAWER), 'index.html')) { news = true; for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage('newer'); }
  } catch (_) { /* no connection, or not a good copy: keep the one we have */ }
}

self.addEventListener('message', e => { if (e.data === 'news?' && news && e.source) e.source.postMessage('newer'); }); // for a page that was not listening yet

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  const page = e.request.mode === 'navigate', name = page ? 'index.html' : u.pathname.split('/').pop() || 'index.html';
  if (!FILES.includes(name)) return;
  e.respondWith((async () => (await (await caches.open(DRAWER)).match(name)) || fetch(e.request))());
  if (page) { news = false; e.waitUntil(look()); }
});
