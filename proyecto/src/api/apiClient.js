export const postArticle = async (articlePayload) => {
    console.log(" Intentando enviar al servidor...", articlePayload);
    
    // Aquí apuntaremos al backend de Node.js (Express) en el futuro
    const response = await fetch('http://192.168.0.28:3000/api/articles', { // 192.168.0.28         10.21.4.94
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