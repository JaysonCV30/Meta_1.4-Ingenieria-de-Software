import { saveArticleOffline } from '../db/localRepository.js';
import { initSyncManager } from '../services/syncManager.js';

initSyncManager();

const showFeedback = (message, isError = true) => {
    // Si no tienes el div #feedback en el HTML, lo creamos dinámicamente o lo enviamos como alert temporal
    let feedback = document.getElementById('feedback');
    if (!feedback) {
        feedback = document.createElement('div');
        feedback.id = 'feedback';
        document.body.prepend(feedback); // Lo pone arriba
    }
    feedback.textContent = message;
    feedback.style.color = isError ? "#e74c3c" : "#27ae60";
    feedback.style.fontWeight = "bold";
    feedback.style.padding = "10px";
    feedback.style.textAlign = "center";
    
    setTimeout(() => { feedback.textContent = ''; }, 5000);
};

const validateForm = (title, author, file) => {
    if (title.length < 5) return showFeedback('Título muy corto (mínimo 5 caracteres)'), false;
    if (author.length < 3) return showFeedback('Ingrese el nombre completo'), false;
    if (!file) return showFeedback('Debe adjuntar un archivo PDF'), false;
    if (file.type !== "application/pdf") return showFeedback('Error: Formato debe ser PDF'), false;
    if (file.size > 2 * 1024 * 1024) return showFeedback('El archivo excede los 2MB'), false;
    return true;
};

document.getElementById('submissionForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = document.getElementById('title').value.trim();
    const author = document.getElementById('author').value.trim();
    const file = document.getElementById('pdfFile').files[0];

    if (!validateForm(title, author, file)) return;

    // Convertir a Base64
    const toBase64 = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = (error) => reject(error);
    });

    try {
        const base64Content = await toBase64(file);
        const articleData = { id: Date.now(), title, author, fileName: file.name, fileData: base64Content };

        // 1. Guardar en IndexedDB (Siempre funciona, offline u online)
        await saveArticleOffline(articleData);
        
        showFeedback(navigator.onLine ? 
            '✅ Guardado. Sincronizando con el servidor...' : 
            '📴 Guardado localmente. Se enviará al reconectar.', false);
            
        e.target.reset();
        
        // 2. Disparar sincronización
        if(navigator.onLine) {
            window.dispatchEvent(new Event('online'));
        }
    } catch (err) {
        console.error(err);
        showFeedback('Error fatal al guardar en disco.');
    }
});