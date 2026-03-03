# PeerReview Pro - PWA Offline-First (Meta 1.7)

Este proyecto implementa una arquitectura Offline-First utilizando Vanilla JavaScript, IndexedDB, y un motor de sincronización en segundo plano.

## Requisitos Previos
Para que los módulos de ES6 (`type="module"`) y el Service Worker / Sync Manager funcionen, el proyecto **no puede abrirse dando doble clic al archivo HTML**. 
* Debes usar un servidor local (ej. extensión **Live Server** en VS Code).

## Cómo probar la funcionalidad Offline-First
1. Abre la aplicación usando Live Server.
2. Abre las herramientas de desarrollador en tu navegador (F12).
3. Ve a la pestaña **Network (Red)** y cambia el estado de "Sin límite" (No throttling) a **Offline**.
4. Llena el formulario con un título, autor y adjunta un archivo `.pdf`.
5. Haz clic en "Enviar a Revisión".
6. Verás un mensaje indicando: *"Guardado localmente. Se enviará al reconectar."*
7. Si vas a la pestaña **Application > IndexedDB**, verás los datos almacenados en `articles` y la tarea pendiente en `sync_queue`.
8. Vuelve a la pestaña **Network** y quita el modo Offline. En la consola verás cómo el sistema detecta la red y comienza a sincronizar automáticamente.

## Estructura del Proyecto
- `/src/api/`: Cliente de conexión con el backend Node.js.
- `/src/db/`: Repositorio local (IndexedDB) y transacciones.
- `/src/services/`: Motor de sincronización (SyncManager).
- `/src/ui/`: Interfaz de usuario y controladores DOM.