require('dotenv').config({ quiet: true });

const {
    cleanupExpiredTokens
} = require('../src/modules/auth/token.service');

const { pool } = require('../src/config/database');

async function runCleanup() {

    try {

        console.log('========================================');
        console.log(' DONORCONNECT TOKEN CLEANUP');
        console.log('========================================');

        const deletedCount = await cleanupExpiredTokens();

        console.log(
            `Expired token records removed: ${deletedCount}`
        );

        console.log('TOKEN CLEANUP SUCCESSFUL');

    } catch (error) {

        console.error(
            'Token cleanup failed:',
            error.code || error.name
        );

        process.exitCode = 1;

    } finally {

        await pool.end();

    }

}

runCleanup();