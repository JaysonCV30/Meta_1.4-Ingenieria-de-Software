export const postArticle = async (articlePayload) => {
    console.log("🌐 Intentando enviar al servidor...", articlePayload);
    
    // Aquí apuntaremos al backend de Node.js (Express) en el futuro
    const response = await fetch('http://localhost:3000/api/articles', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(articlePayload)
    });

    if (!response.ok) {
        throw new Error(`Error del servidor: ${response.status}`);
    }

    return await response.json();
};