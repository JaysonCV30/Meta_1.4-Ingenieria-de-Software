import { openDB } from './database.js'; 

export const saveArticleOffline = async (articleData, isFromServer = false) => {
    const db = await openDB();
    
    return new Promise((resolve, reject) => {
        // Abrimos transacción en ambas tablas
        const transaction = db.transaction(['articles', 'sync_queue'], 'readwrite');
        const articlesStore = transaction.objectStore('articles');
        const queueStore = transaction.objectStore('sync_queue');

        // Guardamos el artículo. Si viene del server, evitamos el 'pending_sync'.
        if (!isFromServer) {
            articleData.status = 'pending_sync';
        } else {
            // Aseguramos que los artículos descargados tengan un estado visual correcto
            articleData.status = articleData.status === 'pending_sync' ? 'recibido' : (articleData.status || 'recibido');
        }
        
        articlesStore.put(articleData);

        // Solo metemos la tarea a la cola de sincronización si el artículo es NUEVO (no viene del servidor)
        if (!isFromServer) {
            const syncTask = {
                id: Date.now().toString(), // ID de la tarea
                action: 'CREATE',
                payload: articleData,
                timestamp: new Date().getTime()
            };
            queueStore.add(syncTask);
        }

        transaction.oncomplete = () => {
            console.log(isFromServer ? 'Artículo guardado localmente (desde Servidor)' : 'Artículo guardado localmente y encolado para sincronización');
            resolve(articleData);
        };

        transaction.onerror = (err) => {
            console.error('Error en transacción local', err);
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

export const getAllArticles = async () => {
    const db = await openDB();
    return new Promise((resolve) => {
        const transaction = db.transaction(['articles'], 'readonly');
        const store = transaction.objectStore('articles');
        const request = store.getAll(); // Obtenemos todos los registros
        request.onsuccess = () => resolve(request.result);
    });
};

// Función para guardar revisiones (Aceptar/Rechazar) offline
export const saveReviewOffline = async (serverId, status, comments) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['articles', 'sync_queue'], 'readwrite');
        const articlesStore = transaction.objectStore('articles');
        const queueStore = transaction.objectStore('sync_queue');

        // Actualizar el artículo localmente para feedback visual inmediato
        const request = articlesStore.getAll(); 
        request.onsuccess = () => {
            const articles = request.result;
            // Buscamos por serverId ya que el artículo ya existe en el servidor
            const article = articles.find(a => a.serverId === serverId);
            if (article) {
                article.status = status;
                article.reviewer_comments = comments; 
                articlesStore.put(article);
            }
        };

        // Encolar la tarea de sincronización
        const syncTask = {
            id: `rev-${Date.now()}`,
            action: 'UPDATE_REVIEW',
            payload: { serverId, status, comments },
            timestamp: new Date().getTime()
        };
        queueStore.add(syncTask);

        transaction.oncomplete = () => {
            console.log('Revisión guardada localmente y encolada');
            resolve();
        };
        transaction.onerror = (err) => reject(err);
    });
};