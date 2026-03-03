import { openDB } from './database.js'; // Asumimos que aquí configuras tu DB

export const saveArticleOffline = async (articleData) => {
    const db = await openDB();
    
    return new Promise((resolve, reject) => {
        // Abrimos transacción en ambas tablas
        const transaction = db.transaction(['articles', 'sync_queue'], 'readwrite');
        const articlesStore = transaction.objectStore('articles');
        const queueStore = transaction.objectStore('sync_queue');

        // 1. Guardamos el artículo localmente con status 'pending'
        articleData.status = 'pending_sync';
        articlesStore.put(articleData);

        // 2. Registramos la operación en la cola
        const syncTask = {
            id: Date.now().toString(), // ID de la tarea
            action: 'CREATE',
            payload: articleData,
            timestamp: new Date().getTime()
        };
        queueStore.add(syncTask);

        transaction.oncomplete = () => {
            console.log('✅ Guardado localmente y encolado para sincronización');
            resolve(articleData);
        };

        transaction.onerror = (err) => {
            console.error('❌ Error en transacción local', err);
            reject(err);
        };
    });
};

export const getPendingSyncTasks = async () => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('sync_queue', 'readonly');
        const store = transaction.objectStore('sync_queue');
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
};

export const deleteSyncTask = async (taskId) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('sync_queue', 'readwrite');
        const store = transaction.objectStore('sync_queue');
        const request = store.delete(taskId);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
};

export const updateArticleStatus = async (localId, newStatus, serverId) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('articles', 'readwrite');
        const store = transaction.objectStore('articles');
        const getRequest = store.get(localId);

        getRequest.onsuccess = () => {
            const article = getRequest.result;
            if (article) {
                article.status = newStatus;
                if (serverId) article.serverId = serverId;
                store.put(article);
                resolve();
            } else {
                reject(new Error('Artículo no encontrado en IndexedDB'));
            }
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};