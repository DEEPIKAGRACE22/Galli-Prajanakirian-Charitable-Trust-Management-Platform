require('dotenv').config({ quiet: true });

const app = require('./app');

const {
    pool,
    testConnection
} = require('./config/database');

const PORT = Number(process.env.PORT || 3000);

let server;

async function startServer() {

    try {

        await testConnection();

        server = app.listen(
            PORT,
            '127.0.0.1',
            () => {

                console.log(
                    '======================================'
                );

                console.log(
                    'DONORCONNECT BACKEND SERVER'
                );

                console.log(
                    '======================================'
                );

                console.log(
                    'Server running successfully'
                );

                console.log(
                    `URL: http://localhost:${PORT}`
                );

                console.log(
                    `API: http://localhost:${PORT}/api`
                );

                console.log(
                    `Environment: ${process.env.NODE_ENV}`
                );

                console.log(
                    '======================================'
                );
            }
        );

        server.on('error', async (error) => {
            console.error(
                'Server error:',
                error.code || error.message
            );

            await pool.end();
            process.exit(1);
        });

    } catch (error) {

        console.error(
            'Unable to start DonorConnect server'
        );

        await pool.end();
        process.exit(1);
    }
}

function shutdown() {

    console.log('\nShutting down DonorConnect...');

    if (server) {

        server.close(async () => {

            await pool.end();

            console.log('Server stopped successfully');

            process.exit(0);
        });
    }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();