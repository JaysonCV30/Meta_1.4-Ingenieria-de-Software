export const openDB = () => {
    return new Promise((resolve, reject) => {
        // Abrimos la base de datos 'PeerReviewDB' versión 1
        const request = indexedDB.open('PeerReviewDB', 1);

        // onupgradeneeded se ejecuta si la BD no existe o cambia de versión
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            
            if (!db.objectStoreNames.contains('articles')) {
                db.createObjectStore('articles', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('sync_queue')) {
                db.createObjectStore('sync_queue', { keyPath: 'id' });
            }
            console.log('📦 Estructura de IndexedDB inicializada.');
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
};