const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
// Aumentamos el límite del JSON porque los PDF en Base64 son pesados
app.use(express.json({ limit: '10mb' })); 

// Endpoint de Sincronización (Recibe datos del SyncManager del Frontend)
app.post('/api/articles', async (req, res) => {
    const { id: localId, title, author, fileName, fileData } = req.body;
    
    let conn;
    try {
        conn = await pool.getConnection();
        
        // Insertamos el artículo en MariaDB
        const result = await conn.query(
            `INSERT INTO articles (title, author, file_name, file_data, client_local_id) 
             VALUES (?, ?, ?, ?, ?)`,
            [title, author, fileName, fileData, localId]
        );

        console.log(` Artículo sincronizado: "${title}" de ${author}`);

        // Respondemos con éxito y le damos al frontend el ID real del servidor
        res.status(200).json({
            message: 'Sincronización exitosa',
            server_id: Number(result.insertId),
            local_id: localId
        });

    } catch (err) {
        console.error(' Error en la base de datos:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    } finally {
        if (conn) conn.release(); // Siempre liberamos la conexión
    }
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(` Servidor Backend corriendo en http://localhost:${PORT}`);
});