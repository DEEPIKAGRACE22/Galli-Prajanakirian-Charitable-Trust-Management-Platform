const {
    pool,
    testConnection
} = require('../src/config/database');

async function runTest() {

    console.log('================================');
    console.log('DONORCONNECT DATABASE TEST');
    console.log('================================');

    try {

        await testConnection();

        const [tables] = await pool.query(
            'SHOW TABLES'
        );

        console.log('\nAvailable tables:');
        console.table(tables);

        const [donors] = await pool.query(
            'SELECT COUNT(*) AS total FROM donors'
        );

        console.log(
            'Total sample donors:',
            donors[0].total
        );

        const [eligible] = await pool.query(`
            SELECT COUNT(*) AS total
            FROM donors
            WHERE consent_status = 'OPTED_IN'
            AND status = 'ACTIVE'
        `);

        console.log(
            'Eligible sample donors:',
            eligible[0].total
        );

        console.log('\n================================');
        console.log('DATABASE TEST PASSED');
        console.log('================================');

    } catch (error) {

        console.error('DATABASE TEST FAILED');
        console.error(error.code || error.message);

        process.exitCode = 1;

    } finally {

        await pool.end();

    }
}

runTest();