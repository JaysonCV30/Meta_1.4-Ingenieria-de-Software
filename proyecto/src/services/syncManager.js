import { getPendingSyncTasks, deleteSyncTask, updateArticleStatus } from '../db/localRepository.js';
import { postArticle } from '../api/apiClient.js';

let isSyncing = false;

export const initSyncManager = () => {
    // Escuchar cuando la conexión regrese
    window.addEventListener('online', processSyncQueue);
    
    // Intentar sincronizar al arrancar la app por si hay pendientes
    if (navigator.onLine) {
        processSyncQueue();
    }
};

const processSyncQueue = async () => {
    if (isSyncing || !navigator.onLine) return;
    
    isSyncing = true;
    console.log('🔄 Iniciando sincronización...');

    try {
        const tasks = await getPendingSyncTasks(); // Obtiene de IndexedDB
        
        for (const task of tasks) {
            try {
                if (task.action === 'CREATE') {
                    // 1. Enviar al Backend (Node.js)
                    const serverResponse = await postArticle(task.payload);
                    
                    // 2. Si el servidor responde 200 OK, actualizamos lo local
                    await updateArticleStatus(task.payload.id, 'synced', serverResponse.server_id);
                    
                    // 3. Borramos la tarea de la cola
                    await deleteSyncTask(task.id);
                    console.log(`✅ Tarea ${task.id} sincronizada con éxito`);
                }
            } catch (error) {
                console.error(`⚠️ Falló la tarea ${task.id}. Se reintentará luego.`, error);
                // Si falla por red, rompemos el ciclo para no bloquear todo
                if (!navigator.onLine) break; 
            }
        }
    } finally {
        isSyncing = false;
        console.log('🏁 Sincronización finalizada');
    }
};