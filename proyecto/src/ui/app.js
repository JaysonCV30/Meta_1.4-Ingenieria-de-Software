import { saveArticleOffline, getAllArticles, saveReviewOffline } from '../db/localRepository.js';
import { initSyncManager } from '../services/syncManager.js';

initSyncManager();

// 1. REGISTRO DEL SERVICE WORKER
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('Service Worker registrado', reg))
            .catch(err => console.error('Error al registrar SW', err));
    });
}

// 2. UI: FEEDBACK Y VALIDACIÓN
const showFeedback = (message, isError = true) => {
    let feedback = document.getElementById('feedback');
    if (!feedback) {
        feedback = document.createElement('div');
        feedback.id = 'feedback';
        document.body.prepend(feedback);
    }
    feedback.textContent = message;
    feedback.className = isError ? "error-msg" : "success-msg";
    feedback.style.color = isError ? "#e74c3c" : "#27ae60";
    feedback.classList.remove('hidden');

    setTimeout(() => { feedback.classList.add('hidden'); }, 5000);
};

const validateForm = (title, author, file) => {
    if (title.length < 5) return showFeedback('Título muy corto (mínimo 5 caracteres)'), false;
    if (author.length < 3) return showFeedback('Ingrese el nombre completo'), false;
    if (!file) return showFeedback('Debe adjuntar un archivo PDF'), false;
    if (file.type !== "application/pdf") return showFeedback('Error: Formato debe ser PDF'), false;
    if (file.size > 2 * 1024 * 1024) return showFeedback('El archivo excede los 2MB'), false;
    return true;
};

// 3. SISTEMA DE AUTENTICACIÓN (Login/Registro)
let isLoginMode = true; // Empieza en modo Login

const toggleAuthMode = () => {
    isLoginMode = !isLoginMode;
    document.getElementById('auth-title').textContent = isLoginMode ? 'Iniciar Sesión' : 'Registrarse';
    document.getElementById('btn-auth').textContent = isLoginMode ? 'Entrar' : 'Crear Cuenta';
    document.getElementById('toggle-auth').textContent = isLoginMode ? '¿No tienes cuenta? Regístrate aquí' : '¿Ya tienes cuenta? Inicia sesión';

    // Muestra u oculta el selector de rol
    const roleGroup = document.getElementById('role-group');
    if (isLoginMode) {
        roleGroup.classList.add('hidden');
    } else {
        roleGroup.classList.remove('hidden');
    }
};

document.getElementById('toggle-auth').addEventListener('click', toggleAuthMode);

document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    if (!username || !password) return showFeedback('Llena todos los campos');

    const url = isLoginMode ? 'http://192.168.0.28:3000/api/login' : 'http://192.168.0.28:3000/api/register'; // 192.168.0.28              10.21.4.94
    const payload = { username, password };

    if (!isLoginMode) {
        payload.role = document.getElementById('role').value;
    }

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (response.ok) {
            // Guardamos al usuario en localStorage
            const userToSave = isLoginMode ? data.user : { id: data.userId, username, role: payload.role };
            localStorage.setItem('currentUser', JSON.stringify(userToSave));

            showFeedback(`¡Bienvenido, ${username}!`, false);
            document.getElementById('authForm').reset();
            checkAuthState(); // Actualizamos la vista
        } else {
            showFeedback(data.error || 'Error en autenticación');
        }
    } catch (err) {
        console.error(err);
        showFeedback('Error de conexión con el servidor. ¿Estás online?');
    }
});

document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('currentUser');
    checkAuthState();
});

// Función central que decide qué mostrar según quién está logueado
const checkAuthState = async () => {
    const userStr = localStorage.getItem('currentUser');
    const authSection = document.getElementById('auth-section');
    const mainApp = document.getElementById('main-app');
    const btnLogout = document.getElementById('btn-logout');
    const submitSection = document.getElementById('submit-section');

    if (userStr) {
        // Usuario LOGUEADO
        const user = JSON.parse(userStr);
        authSection.classList.add('hidden');
        mainApp.classList.remove('hidden');
        btnLogout.classList.remove('hidden');

        if (user.role === 'autor') {
            mainApp.classList.add('author-layout');
        } else {
            mainApp.classList.remove('author-layout');
        }

        // Lógica de Permisos: Si es revisor, NO puede enviar artículos
        if (user.role === 'revisor') {
            submitSection.classList.add('hidden');
        } else {
            submitSection.classList.remove('hidden');
            // Auto-llenamos el nombre del autor 
            document.getElementById('author').value = user.username;
        }

        await renderDashboard();
        await hydrateFromBackend();
    } else {
        // Usuario NO logueado
        authSection.classList.remove('hidden');
        mainApp.classList.add('hidden');
        btnLogout.classList.add('hidden');
    }
};

// 4. LÓGICA DEL DASHBOARD (Renderizado Dinámico)
async function renderDashboard() {
    const articlesList = document.getElementById('articlesList');
    if (!articlesList) return;

    const userStr = localStorage.getItem('currentUser');
    if (!userStr) return;
    const user = JSON.parse(userStr);

    const submitSection = document.getElementById('submit-section');
    if (submitSection) {
        if (user.role === 'autor') {
            submitSection.classList.remove('hidden'); 
        } else {
            submitSection.classList.add('hidden'); 
        }
    }

    let articles = await getAllArticles();

    // Filtro por Rol: 
    // - El Autor solo ve lo suyo. 
    // - El Revisor solo ve los que le fueron asignados.
    // - El Editor ve TODO.
    if (user.role === 'autor') {
        articles = articles.filter(art => art.author_id === user.id || art.author === user.username);
    } else if (user.role === 'revisor') {
        articles = articles.filter(art => art.assignedTo === user.username);
    }

    articles.sort((a, b) => b.timestamp - a.timestamp);

    articlesList.innerHTML = articles.map(art => {
        // Determinamos el color del badge según el estado
        const statusClass = art.status ? art.status.toLowerCase().replace(' ', '-') : 'recibido';

        // LÓGICA PARA EL EDITOR 
        let alertHtml = '';
        let editorControls = '';
        
        if (user.role === 'editor') {
            // Calcular días transcurridos
            const submitDate = new Date(art.timestamp);
            const today = new Date();
            const diffTime = Math.abs(today - submitDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            // JTBD 1: Alerta visual roja tras 15 días si no hay resolución
            const isPending = !art.status || art.status.toLowerCase() === 'recibido' || art.status === 'pending_sync';
            if (diffDays >= 15 && isPending) {
                alertHtml = `<div class="editor-alert"> ¡Alerta! ${diffDays} días sin respuesta. Contactar revisor.</div>`;
            }

            // SOLO mostrar botones si el artículo sigue pendiente (no ha sido aceptado/rechazado)
            if (isPending) {
                editorControls = `
                    <hr>
                    <div class="editor-actions">
                        ${alertHtml}
                        <div id="assign-container-${art.id}" style="margin-bottom: 10px;"></div>
                        <div class="btn-group">
                            <button class="btn-primary" onclick="loadReviewerSelect('${art.id}')">Asignar Revisor</button>
                        </div>
                    </div>
                `;
            } else {
                 editorControls = `<p style="color: gray; font-size: 0.9em; margin-top: 10px;"><em>Estado actual: ${art.status}</em></p>`;
             }
        }

        return `
        <div class="article-card">
            <span class="status-badge status-${statusClass}">
                ${art.status === 'pending_sync' ? ' Sincronizando' : (art.status || 'Recibido').toUpperCase()}
            </span>
            <div class="article-info">
                <h3>${art.title}</h3>
                <p><strong>Autor:</strong> ${art.author}</p>
                <p><strong>Fecha:</strong> ${new Date(art.timestamp).toLocaleDateString()}</p>
                
                ${art.reviewerComments ? `
                    <div class="comments-box">
                        <strong>Comentarios del Revisor:</strong>
                        <p>${art.reviewerComments}</p>
                    </div>
                ` : ''}

                <div class="actions">
                    <button class="btn-small" onclick="window.openPdf('${art.id}')">📄 Leer Manuscrito</button>
                    
                    ${(user.role === 'revisor' && art.status !== 'Aceptado' && art.status !== 'Rechazado') ? `
                        <hr>
                        <div class="review-controls">
                            <textarea id="comm-${art.serverId}" placeholder="Escribe un comentario...">${art.reviewerComments || ''}</textarea>
                            <div class="btn-group">
                                <button class="btn-approve" onclick="submitReview(${art.serverId}, 'Aceptado')">Aceptar</button>
                                <button class="btn-reject" onclick="submitReview(${art.serverId}, 'Rechazado')">Rechazar</button>
                            </div>
                        </div>
                    ` : ''}

                    ${editorControls /* Aquí se inyectan los controles si es Editor */}
                </div>
            </div>
        </div>
    `}).join('');
}

// 5. EVENTO DE ENVÍO DE ARTÍCULOS
document.getElementById('submissionForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = document.getElementById('title').value.trim();
    const author = document.getElementById('author').value.trim();
    const file = document.getElementById('pdfFile').files[0];

    const userStr = localStorage.getItem('currentUser');
    const user = userStr ? JSON.parse(userStr) : null;

    if (!validateForm(title, author, file)) return;

    const toBase64 = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = (error) => reject(error);
    });

    try {
        const base64Content = await toBase64(file);

        const articleData = {
            id: Date.now().toString(),
            title,
            author,
            author_id: user ? user.id : null, // Asociamos el artículo a quien lo sube
            fileName: file.name,
            fileData: base64Content,
            status: 'recibido',
            timestamp: Date.now()
        };

        await saveArticleOffline(articleData);

        showFeedback(navigator.onLine ?
            'Guardado. Sincronizando...' :
            'Guardado localmente. Se enviará al reconectar.', false);

        e.target.reset();

        // Mantenemos el nombre del autor lleno después de limpiar el form
        if (user) document.getElementById('author').value = user.username;

        await renderDashboard();

        if (navigator.onLine) {
            window.dispatchEvent(new Event('online'));
        }
    } catch (err) {
        console.error(err);
        showFeedback('Error fatal al guardar en IndexedDB.');
    }
});

// 6. SINCRONIZACIÓN Y VISOR PDF
async function hydrateFromBackend() {
    if (!navigator.onLine) return;

    try {
        console.log("Sincronizando datos desde el servidor...");
        const response = await fetch('http://192.168.0.28:3000/api/articles'); // 192.168.0.28                 10.21.4.94
        const remoteArticles = await response.json();

        for (const art of remoteArticles) {
            await saveArticleOffline(art, true);
        }

        await renderDashboard();
        console.log("Dashboard actualizado con datos del servidor");
    } catch (err) {
        console.warn("No se pudo sincronizar con el backend:", err);
    }
}

window.addEventListener('sync-completed', () => {
    console.log("Sincronización exitosa detectada. Actualizando vista...");
    renderDashboard();
});

window.openPdf = async (id) => {
    try {
        const articles = await getAllArticles();
        const article = articles.find(art => art.id === id.toString() || art.serverId === id);

        if (article && article.fileData) {
            const newWindow = window.open();
            if (newWindow) {
                newWindow.document.write(
                    `<html>
                        <head><title>Manuscrito - ${article.title}</title></head>
                        <body style="margin:0; padding:0; overflow:hidden;">
                            <iframe src="${article.fileData}" frameborder="0" style="border:0; width:100vw; height:100vh;" allowfullscreen></iframe>
                        </body>
                    </html>`
                );
            } else {
                alert('Tu navegador bloqueó la ventana emergente. Por favor, permite las ventanas emergentes (pop-ups) para este sitio para poder leer el PDF.');
            }
        } else {
            alert('No se encontró el archivo PDF en la base de datos local.');
        }
    } catch (error) {
        console.error("Error abriendo el PDF:", error);
    }
};

// 7. INICIALIZACIÓN
window.addEventListener('DOMContentLoaded', () => {
    checkAuthState(); // Lo primero que hace la app es revisar si hay un usuario
});

document.getElementById('btn-refresh').addEventListener('click', async () => {
    await hydrateFromBackend();
});

window.submitReview = async (serverId, newStatus) => {
    const comments = document.getElementById(`comm-${serverId}`).value.trim();

    try {
        // Ahora usamos la lógica offline
        await saveReviewOffline(serverId, newStatus, comments);

        showFeedback(`Revisión guardada. Se sincronizará al detectar internet.`, false);
        renderDashboard(); // Actualiza la vista para mostrar el nuevo estado y comentarios

        if (navigator.onLine) {
            // Si hay internet, disparamos el evento para que el syncManager actúe ya
            window.dispatchEvent(new Event('online'));
        }
    } catch (error) {
        console.error("Error al procesar revisión:", error);
        showFeedback("Error al guardar la revisión localmente");
    }
};

// Simula la asignación de un revisor
// Carga el <select> en la tarjeta del artículo cuando el editor hace clic en "Asignar Revisor"
window.loadReviewerSelect = async (articleId) => {
    const container = document.getElementById(`assign-container-${articleId}`);
    
    // Si ya está abierto, lo cerramos
    if (container.innerHTML !== '') {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = '<em>Cargando revisores...</em>';
    let reviewers = [];

    // 1. Intentamos buscar los revisores en el servidor
    try {
        reviewers = await fetchReviewers();
        
        // Si tuvimos éxito y hay internet, ACTUALIZAMOS nuestra bóveda local
        if (reviewers.length > 0) {
            localStorage.setItem('offline_reviewers', JSON.stringify(reviewers));
        }
    } catch (error) {
        console.warn("No hay conexión con el servidor. Buscando en caché local...");
    }

    // 2. Si falló la petición o devolvió 0 revisores (porque estamos offline)
    if (reviewers.length === 0) {
        const cachedReviewers = localStorage.getItem('offline_reviewers');
        if (cachedReviewers) {
            // Rescate exitoso.Usamos los que guardamos la última vez que tuvimos internet
            reviewers = JSON.parse(cachedReviewers);
            console.log("Cargando revisores desde la memoria local");
        }
    }

    // 3. Si de plano no hay internet Y NUNCA se han descargado antes
    if (reviewers.length === 0) {
        container.innerHTML = '<span class="error-msg">Sin conexión. Conéctate a internet al menos una vez para descargar la lista de revisores.</span>';
        return;
    }

    // Construimos el HTML del select 
    let selectHtml = `
        <select id="select-reviewer-${articleId}" style="padding: 5px; margin-right: 5px;">
            <option value="">-- Selecciona un Revisor --</option>
            ${reviewers.map(r => `<option value="${r.username}">${r.username}</option>`).join('')}
        </select>
        <button class="btn-small" style="background-color: #27ae60;" onclick="confirmAssign('${articleId}')">Confirmar</button>
    `;
    
    container.innerHTML = selectHtml;
};

// Función que ejecuta la asignación conectándose al backend
window.confirmAssign = async (articleId) => {
    const selectElement = document.getElementById(`select-reviewer-${articleId}`);
    const selectedReviewer = selectElement.value;

    if (!selectedReviewer) {
        showFeedback('Por favor, selecciona un revisor de la lista.', true);
        return;
    }

    try {
        // Cambiamos el texto para mostrar que está procesando
        document.getElementById(`assign-container-${articleId}`).innerHTML = '<em>Guardando asignación...</em>';

        const articles = await getAllArticles();
        const article = articles.find(a => a.id === articleId || a.serverId == articleId);
        const targetId = article.serverId || articleId;

        try {
            // Intentar enviar al servidor (ONLINE)
            const response = await fetch(`http://192.168.0.28:3000/api/articles/${targetId}/assign`, {    // 192.168.0.28            10.21.4.94
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reviewer: selectedReviewer })
            });

            if (!response.ok) throw new Error('Error al guardar en el servidor');

            showFeedback(`Artículo asignado a ${selectedReviewer} exitosamente.`, false);
            await hydrateFromBackend(); // Refresca los datos reales del backend
            
        } catch (networkError) {
            // Falló la red (OFFLINE). Rescatamos la operación.
            console.warn('Modo offline detectado. Guardando en bandeja de salida...', networkError);
            
            // 1. Guardamos la tarea en una "bandeja de salida" local
            let offlineQueue = JSON.parse(localStorage.getItem('offline_assignments') || '[]');
            offlineQueue.push({ targetId, reviewer: selectedReviewer, timestamp: Date.now() });
            localStorage.setItem('offline_assignments', JSON.stringify(offlineQueue));

            // 2. Mostramos un mensaje amigable
            showFeedback(`Guardado localmente. Se asignará a ${selectedReviewer} en cuanto haya internet.`, false);
            
            // 3. Cambiamos visualmente el botón para que el Editor sepa que está en cola
            document.getElementById(`assign-container-${articleId}`).innerHTML = '<span style="color: #f39c12; font-weight: bold;"> Asignación pendiente de sincronizar</span>';
        }

    } catch (error) {
        // Solo llegamos aquí si hay un error crítico (como que no encuentre el artículo en local)
        console.error('Error al preparar la asignación:', error);
        showFeedback('Hubo un error interno al preparar el artículo.', true);
        document.getElementById(`assign-container-${articleId}`).innerHTML = ''; // Limpiar
    }
};

// Función para obtener la lista de revisores desde el backend
async function fetchReviewers() {
    try {
        const response = await fetch('http://192.168.0.28:3000/api/users');  // 192.168.0.28               10.21.4.94
        if (!response.ok) throw new Error('No se pudo cargar la lista de usuarios');
        
        const users = await response.json();
        // Filtramos solo los que son revisores
        return users.filter(user => user.role === 'revisor');
    } catch (error) {
        console.error("Error obteniendo revisores:", error);
        return [];
    }
}