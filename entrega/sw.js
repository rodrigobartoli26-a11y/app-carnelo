// Guarda só a tela do entregador, para ela abrir de novo na rua mesmo com sinal fraco. Com internet, sempre pega a versão mais nova.
const VERSAO = 'entrega-v1.15.1';
const ARQUIVOS = ['./', 'entrega.js', '../css/app.css', '../js/config.js', '../js/base.js', '../js/ler.js', '../icons/logo.png', '../icons/emblema.png', '../icons/icone-192.png', '../fonts/m500.woff2', '../fonts/m700.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('entrega-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const guardado = () => caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true }));
  e.respondWith((async () => { const c = new AbortController(), t = setTimeout(() => c.abort(), 4000); try { const r = await fetch(e.request.url, { signal: c.signal }); if (r.ok) return r; return await guardado() || r; } catch (x) { return await guardado() || fetch(e.request); } finally { clearTimeout(t); } })());
});
