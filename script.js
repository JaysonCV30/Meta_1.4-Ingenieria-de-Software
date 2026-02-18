const showFeedback = (message, isError = true) => {
    const feedback = document.getElementById('feedback');
    feedback.textContent = message;
    feedback.style.color = isError ? "#e74c3c" : "#27ae60";
    feedback.classList.remove('hidden');
    // Desaparece después de 5 segundos
    setTimeout(() => feedback.classList.add('hidden'), 5000);
};

const validateForm = (title, author, file) => {
    if (title.length < 5) {
        showFeedback('El título es demasiado corto (mínimo 5 caracteres)');
        return false;
    }
    if (author.length < 3) {
        showFeedback('Por favor, ingrese el nombre completo del autor');
        return false;
    }
    if (!file) {
        showFeedback('Debe adjuntar un archivo PDF');
        return false;
    }
    // ESTA ES LA CORRECCIÓN CLAVE PARA EL ERROR DEL .PNG
    if (file.type !== "application/pdf") {
        showFeedback('Error: El formato debe ser estrictamente PDF');
        return false;
    }
    return true;
};

document.getElementById('submissionForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    const title = document.getElementById('title').value.trim();
    const author = document.getElementById('author').value.trim();
    const fileInput = document.getElementById('pdfFile');
    const file = fileInput.files[0];

    // --- NUEVA VALIDACIÓN DE SEGURIDAD (Fase 2.2) ---
    
    // 1. Validar que el archivo sea estrictamente PDF
    if (file && file.type !== "application/pdf") {
        alert("Error: Solo se permiten archivos en formato PDF. El archivo seleccionado es: " + file.type);
        fileInput.value = ""; // Limpiar el input para seguridad
        return; // Detener la ejecución
    }

    // 2. Validar tamaño (2MB)
    if (file && file.size > 2 * 1024 * 1024) {
        alert("El archivo excede los 2MB. Por favor, sube una versión más ligera.");
        return;
    }

    const toBase64 = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = (error) => reject(error);
    });

    try {
        const base64Content = await toBase64(file);

        const articleData = {
            id: Date.now(),
            title: title,
            author: author,
            fileName: file.name,
            fileType: file.type, // Guardamos el tipo para verificar
            fileData: base64Content,
            status: 'Recibido',
            timestamp: new Date().toISOString()
        };

        console.log('✅ Envío validado y capturado:', articleData);
        alert(`¡Éxito! El manuscrito "${title}" ha sido capturado correctamente.`);

        event.target.reset(); 
    } catch (err) {
        console.error("Error al procesar el envío:", err);
    }
});