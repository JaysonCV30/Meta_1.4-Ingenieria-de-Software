const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); 

// Endpoint de Sincronización
app.post('/api/articles', async (req, res) => {
    const { id: localId, title, author, fileName, fileData } = req.body;
    
    let conn;
    try {
        conn = await pool.getConnection();
        
        const [result] = await conn.query(
            `INSERT INTO articles (title, author, file_name, file_data, client_local_id) 
             VALUES (?, ?, ?, ?, ?)`,
            [title, author, fileName, fileData, localId]
        );

        console.log(`Artículo sincronizado: "${title}" de ${author}`);

        res.status(200).json({
            message: 'Sincronización exitosa',
            server_id: Number(result.insertId),
            local_id: localId
        });

    } catch (err) {
        console.error('Error en la base de datos:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    } finally {
        if (conn) conn.release();
    }
});

// Registrar un nuevo usuario
app.post('/api/register', async (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({ error: 'Faltan datos requeridos' });
    }

    try {
        const [result] = await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, password, role]
        );
        res.status(201).json({ message: 'Usuario registrado con éxito', userId: result.insertId, role });
    } catch (error) {
        console.error('Error al registrar usuario:', error);
        // El error 1062 es cuando el 'username' ya existe en la base de datos
        if (error.code === 'ER_DUP_ENTRY') {
            res.status(409).json({ error: 'El nombre de usuario ya está en uso' });
        } else {
            res.status(500).json({ error: 'Error interno del servidor' });
        }
    }
});

// Iniciar sesión (Login)
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [users] = await pool.query(
            'SELECT id, username, role FROM users WHERE username = ? AND password = ?',
            [username, password]
        );

        if (users.length > 0) {
            // Usuario encontrado, mandamos sus datos al frontend
            res.json({ message: 'Login exitoso', user: users[0] });
        } else {
            // Credenciales incorrectas
            res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
        }
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para obtener todos los usuarios (o filtrados por rol)
app.get('/api/users', async (req, res) => {
    try {
        // Hacemos una consulta a MySQL para traer id, username y role.
        const [users] = await pool.query('SELECT id, username, role FROM users');
        res.json(users);
    } catch (error) {
        console.error('Error al obtener usuarios:', error);
        res.status(500).json({ error: 'Error interno del servidor al obtener usuarios' });
    }
});

// Endpoint para traer los datos
app.get('/api/articles', async (req, res) => {
    let conn;
    try {
        conn = await pool.getConnection();
        
        const [rows] = await conn.query("SELECT * FROM articles ORDER BY created_at DESC");
        
        const articles = rows.map(row => ({
            id: row.client_local_id || row.id.toString(),
            serverId: row.id,
            title: row.title,
            author: row.author,
            fileName: row.file_name,
            fileData: row.file_data,
            status: row.status || 'Recibido',
            reviewerComments: row.reviewer_comments || '',
            assignedTo: row.assigned_to, 
            timestamp: new Date(row.created_at).getTime()
        }));

        res.json(articles);
    } catch (err) {
        console.error('Error al obtener artículos:', err);
        res.status(500).json({ error: 'Error al obtener datos del servidor' });
    } finally {
        if (conn) conn.release();
    }
});

// Endpoint para que el Revisor evalúe un artículo
app.put('/api/articles/:id/review', async (req, res) => {
    const { id } = req.params; // El ID del artículo en la base de datos
    const { status, comments } = req.body; // El nuevo estado y los comentarios

    try {
        const [result] = await pool.query(
            'UPDATE articles SET status = ?, reviewer_comments = ? WHERE id = ?',
            [status, comments, id]
        );

        if (result.affectedRows > 0) {
            console.log(`Artículo ${id} evaluado como: ${status}`);
            res.json({ message: 'Revisión guardada con éxito' });
        } else {
            res.status(404).json({ error: 'Artículo no encontrado en el servidor' });
        }
    } catch (error) {
        console.error('Error al guardar revisión:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para que el Editor asigne un revisor
app.put('/api/articles/:id/assign', async (req, res) => {
    const { id } = req.params;
    const { reviewer } = req.body;

    try {
        const newStatus = `En revisión`; 

        const [result] = await pool.query(
            'UPDATE articles SET status = ?, assigned_to = ? WHERE id = ?',
            [newStatus, reviewer, id]
        );

        if (result.affectedRows > 0) {
            console.log(`Artículo ${id} asignado a: ${reviewer}`);
            res.json({ message: 'Asignación guardada con éxito', status: newStatus });
        } else {
            res.status(404).json({ error: 'Artículo no encontrado en el servidor' });
        }
    } catch (error) {
        console.error('Error al asignar revisor:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Iniciar servidor
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor Backend corriendo en http://localhost:${PORT}`);
});