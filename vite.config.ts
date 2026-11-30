import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'boundary-offline-shell',
      apply: 'build',
      enforce: 'post',
      generateBundle(_options, bundle) {
        const assets = Object.keys(bundle).filter((name) => name.startsWith('assets/'));
        const version = createHash('sha256').update(assets.sort().join('\n')).digest('hex').slice(0, 12);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `
const prefix = 'boundary-shell-';
const cacheName = prefix + '${version}';
const shell = ['/', ${assets.map((name) => JSON.stringify('/' + name)).join(', ')}];
const staticPaths = new Set(shell.slice(1));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(
    shell.map((path) => new Request(path, { cache: path === '/' ? 'reload' : 'default' }))
  )).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request, { cache: 'no-cache' }).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match('/', { ignoreVary: true })) ?? Response.error();
    }));
  } else if (staticPaths.has(url.pathname) && !url.search) {
    // Precached files contain identical bytes for every allowed same-origin request.
    // Module and font requests can have a different Origin header than cache.addAll.
    event.respondWith(caches.open(cacheName).then((cache) => cache.match(url.pathname, { ignoreVary: true })).then((entry) => entry ?? fetch(event.request)));
  }
});`,
        });
      },
    },
  ],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});
