/// <reference lib="webworker" />
// Service Worker : précache de tous les assets (100 % hors ligne après la première visite),
// navigation SPA servie depuis le cache, rappels d'échéance via periodicsync.
import { precacheAndRoute, createHandlerBoundToURL, cleanupOutdatedCaches } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { verifierRappels } from './lib/rappels';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// /p/… : page publique de paiement, servie par le réseau quand elle partage le site de l'app.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/p\//] }));

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function rappels() {
  await verifierRappels((titre, corps, tag) => self.registration.showNotification(titre, { body: corps, tag, icon: '/icon-192.png' }));
}

self.addEventListener('periodicsync', (e) => {
  const ev = e as ExtendableEvent & { tag?: string };
  if (ev.tag === 'rappels') ev.waitUntil(rappels());
});
self.addEventListener('message', (e) => {
  if (e.data === 'rappels') e.waitUntil(rappels());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = String(e.notification.tag).split(':')[0];
  e.waitUntil(self.clients.openWindow(id ? `/commandes/${id}` : '/'));
});
