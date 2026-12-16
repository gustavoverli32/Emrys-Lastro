const CACHE_NAME = 'emrys-lastro-v17';
const scopeURL = new URL(self.registration.scope);
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './finance-utils.js', './lastro.css?v=17', './lastro-model.js?v=17', './lastro-agente.js?v=17', './lastro-whatsapp.js?v=17', './lastro.js?v=17', './lastro-dm.woff2'
];

// Instalação do Service Worker & Caching Inicial
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS_TO_CACHE.map(path=>
      new Request(new URL(path,scopeURL),{cache:'reload'})
    ))).then(()=>self.skipWaiting())
  );
});

// Ativação e limpeza de caches antigos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key.startsWith('emrys-lastro-') && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(()=>self.clients.claim())
  );
});

// Interceptação de requisições para funcionamento offline
self.addEventListener('fetch', (event) => {
  const url=new URL(event.request.url);
  if(event.request.method!=='GET' || url.origin!==scopeURL.origin || !url.pathname.startsWith(scopeURL.pathname) ||
     url.pathname.slice(scopeURL.pathname.length).startsWith('api/'))return;

  // Estratégia Network-First para páginas HTML (Garante que atualizações do app carreguem sempre a versão nova)
  if (event.request.mode==='navigate'||event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      const main=new URL('./index.html',scopeURL).href;
      let response;
      try{
        response=await fetch(event.request,{cache:'reload'});
      }catch{
        return await cache.match(event.request)||await cache.match(main)||Response.error();
      }
      if(response.ok && !url.search && (url.href===main||url.href===scopeURL.href)){
        try{await cache.put(main,response.clone())}catch{}
      }
      return response;
    })());
    return;
  }

  // Cache-first com fallback para outros arquivos estáticos
  event.respondWith(
    caches.match(event.request,{cacheName:CACHE_NAME}).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
          }
        }).catch(() => {/* Offline */});
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      });
    })
  );
});
