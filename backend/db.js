const mysql = require('mysql2/promise'); // Usamos /promise para poder usar async/await

const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'JayCV30603', 
    database: 'peer_review_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool;