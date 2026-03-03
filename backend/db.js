const mariadb = require('mariadb');

const pool = mariadb.createPool({
    host: 'localhost', 
    user: 'root',      // Cambia esto si tu usuario de MariaDB es distinto
    password: '',      // Pon tu contraseña si tienes una
    database: 'peer_review_db',
    connectionLimit: 5
});

module.exports = pool;