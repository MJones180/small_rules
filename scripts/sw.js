// The build fills in the version and the file list. See vite.config.ts.
const CACHE = 'small-rules-__VERSION__';
const FILES = [/* files */];

addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
// A new version takes over once every tab of the old one is closed, and then clears up after it.
addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('small-rules-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim()));
});
addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Some hosts mark files as varying by who asks, which would hide our own copies from us.
  const stored = () => caches.open(CACHE).then((c) => c.match(request.mode === 'navigate' ? './' : request, { ignoreVary: true }));
  // The page itself comes from the network when there is one, so updates show up at once.
  if (request.mode === 'navigate') e.respondWith(fetch(request).catch(async () => (await stored()) ?? Response.error()));
  else e.respondWith(stored().then((hit) => hit ?? fetch(request)));
});
