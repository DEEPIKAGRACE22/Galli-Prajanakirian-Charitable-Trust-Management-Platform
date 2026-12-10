const path = require('path');

require('dotenv').config({
    path: path.resolve(__dirname, '../../.env'),
    quiet: true
});

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,

    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
    multipleStatements: false,

    ssl: {
        rejectUnauthorized: false
    }
});

pool.on('connection', (connection) => {
    connection.query("SET time_zone = '+00:00'");
});

async function testConnection() {
    let connection;

    try {
        connection = await pool.getConnection();

        const [rows] = await connection.query(
            'SELECT DATABASE() AS database_name'
        );

        console.log('MySQL connected successfully');
        console.log('Database:', rows[0].database_name);

        return true;

    } catch (error) {
        console.error(
            'Database connection failed:',
            error.code || error.message
        );

        throw error;

    } finally {
        if (connection) {
            connection.release();
        }
    }
}

module.exports = {
    pool,
    testConnection
};