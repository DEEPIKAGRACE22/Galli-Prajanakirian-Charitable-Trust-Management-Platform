const path = require('node:path');
const fs = require('node:fs');

require('dotenv').config({
    path: path.resolve(__dirname, '../../.env'),
    quiet: true
});

const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';

const isLocalDevelopment =
    process.env.NODE_ENV === 'development' &&
    ['localhost', '127.0.0.1', '::1'].includes(host);

const caPath = process.env.DB_SSL_CA_PATH;

let sslConfig;

if (caPath) {

    sslConfig = {
        ca: fs.readFileSync(path.resolve(caPath)),
        rejectUnauthorized: true,
        verifyIdentity: true,
        minVersion: 'TLSv1.2'
    };

} else if (isLocalDevelopment) {

    sslConfig = {
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2'
    };

    console.warn(
        'Database TLS: local development mode'
    );

} else {

    throw new Error(
        'DB_SSL_CA_PATH is required outside local development'
    );

}

const pool = mysql.createPool({

    host,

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

    ssl: sslConfig

});

pool.on('connection', connection => {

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

        console.log(
            'Database:',
            rows[0].database_name
        );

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