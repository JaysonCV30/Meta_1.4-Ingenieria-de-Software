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
    console.log('Iniciando sincronización...');

    try {
        const tasks = await getPendingSyncTasks(); // Obtiene de IndexedDB

        for (const task of tasks) {
            try {
                if (task.action === 'CREATE') {
                    // 1. Enviar al Backend (Node.js)
                    const serverResponse = await postArticle(task.payload);

                    // 2. Si el servidor responde 200 OK, actualizamos lo local
                    await updateArticleStatus(task.payload.id, 'Sincronizado', serverResponse.server_id);

                    // 3. Borramos la tarea de la cola
                    await deleteSyncTask(task.id);
                    console.log(`Tarea ${task.id} sincronizada con éxito`);

                    window.dispatchEvent(new CustomEvent('sync-completed'));
                }
                // Dentro de tu bucle for (const task of tasks) en syncManager.js
                if (task.action === 'UPDATE_REVIEW') {
                    const { serverId, status, comments } = task.payload;

                    // Llamada al endpoint PUT que configuramos antes
                    const response = await fetch(`http://10.21.4.94:3000/api/articles/${serverId}/review`, { // 192.168.0.28
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status, comments })
                    });

                    if (response.ok) {
                        await deleteSyncTask(task.id);
                        console.log(`Revisión del artículo ${serverId} sincronizada con el servidor`);
                        window.dispatchEvent(new CustomEvent('sync-completed'));
                    }
                }
            } catch (error) {
                console.error(`Falló la tarea ${task.id}. Se reintentará luego.`, error);
                // Si falla por red, rompemos el ciclo para no bloquear todo
                if (!navigator.onLine) break;
            }
        }

        const offlineAssignments = JSON.parse(localStorage.getItem('offline_assignments') || '[]');
        
        if (offlineAssignments.length > 0) {
            console.log(`Procesando ${offlineAssignments.length} asignaciones pendientes...`);
            let remainingAssignments = []; // Guardaremos aquí las que fallen por si el internet se vuelve a caer

            for (const assignment of offlineAssignments) {
                try {
                    const response = await fetch(`http://192.168.0.28:3000/api/articles/${assignment.targetId}/assign`, { // 192.168.0.28             10.21.4.94
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ reviewer: assignment.reviewer })
                    });

                    if (response.ok) {
                        console.log(`Asignación offline del artículo ${assignment.targetId} a ${assignment.reviewer} completada`);
                        window.dispatchEvent(new CustomEvent('sync-completed'));
                    } else {
                        throw new Error('El servidor rechazó la asignación');
                    }
                } catch (error) {
                    console.error(`Falló la asignación de ${assignment.targetId}:`, error);
                    remainingAssignments.push(assignment); // La guardamos para reintentar la próxima vez
                    if (!navigator.onLine) break; 
                }
            }

            // Actualizamos la bóveda: si todas pasaron, se limpia. Si alguna falló, se queda guardada.
            if (remainingAssignments.length > 0) {
                localStorage.setItem('offline_assignments', JSON.stringify(remainingAssignments));
            } else {
                localStorage.removeItem('offline_assignments');
            }
        }
    } finally {
        isSyncing = false;
        console.log('Sincronización finalizada');
    }
};