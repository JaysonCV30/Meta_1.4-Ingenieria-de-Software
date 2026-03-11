const CACHE_NAME = 'v1-peer-review-v2'; 

const ASSETS = [
    './',
    './index.html',
    './style.css',
    './manifest.json',
    './proyecto/src/ui/app.js',           
    './proyecto/src/services/syncManager.js', 
    './proyecto/src/db/localRepository.js',
    './proyecto/src/db/database.js',
    '/iconos/icon-192.png',
    '/iconos/icon-512.png',
    './proyecto/src/api/apiClient.js'    
];

// Instalación: Guardar archivos en caché
self.addEventListener('install', (e) => {
    console.log('👷 Service Worker: Instalando y cacheando archivos...');
    e.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                // Usamos un loop para ver cuál falla si es que todavía hay errores
                return Promise.all(
                    ASSETS.map(url => {
                        return cache.add(url).catch(err => console.error(`❌ Falló al cargar: ${url}`, err));
                    })
                );
            })
            .then(() => self.skipWaiting())
    );
});

// Activar: Limpiar cachés viejos
self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(keys.map((key) => {
                if (key !== CACHE_NAME) return caches.delete(key);
            }));
        })
    );
});

// Interceptar peticiones para que funcionen offline
self.addEventListener('fetch', (e) => {
    e.respondWith(
        caches.match(e.request).then((res) => {
            // Retorna el archivo de caché o va a la red
            return res || fetch(e.request);
        })
    );
});