// Guarda o app no celular para abrir sem internet. A cada mudança publicada, subir o número da versão.
const VERSAO = 'carnelo-v1.14.2';
const ARQUIVOS = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/base.js', 'js/lista.js', 'js/fila.js', 'js/ler.js', 'js/pdf.js', 'js/app.js', 'manifest.webmanifest', 'icons/logo.png', 'icons/emblema.png', 'icons/icone-192.png', 'icons/icone-512.png',
  'fonts/m500.woff2', 'fonts/m700.woff2', 'fonts/m500.ttf', 'fonts/m700.ttf', 'fonts/m900.ttf', 'fonts/m800i.ttf', 'icons/tabela-topo.jpg', 'vendor/zxing.js', 'vendor/zxing_reader.wasm', 'vendor/jspdf.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('carnelo-') && k !== VERSAO).map(k => caches.delete(k))); await self.clients.claim();
  if (ks.includes('carnelo-v1.13.0')) for (const c of await self.clients.matchAll({ type: 'window' })) await c.navigate(c.url).catch(() => {}); // a 1.13.0 podia ficar com a tela em branco: abre de novo sozinha
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
