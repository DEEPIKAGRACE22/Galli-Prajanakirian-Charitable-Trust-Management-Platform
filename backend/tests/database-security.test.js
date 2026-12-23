require('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const { pool } = require('../src/config/database');

let passed = 0;

function pass(message) {
    passed++;
    console.log(`[PASS] ${message}`);
}

function testConfiguration(overrides) {

    return spawnSync(
        process.execPath,
        [
            '-e',
            `
            const { pool } = require('./src/config/database');
            pool.end();
            `
        ],
        {
            cwd: process.cwd(),
            env: {
                ...process.env,
                DB_SSL_CA_PATH: '',
                ...overrides
            },
            encoding: 'utf8',
            timeout: 10000
        }
    );

}

async function runTests() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Run these tests only in development mode'
        );
    }

    console.log('');
    console.log('========================================');
    console.log(' DONORCONNECT DATABASE SECURITY TESTS');
    console.log('========================================');
    console.log('');

    // Test 1: Local development configuration

    let result = testConfiguration({
        NODE_ENV: 'development',
        DB_HOST: 'localhost'
    });

    assert.equal(result.status, 0);

    pass('Local development configuration accepted');


    // Test 2: Production without CA certificate

    result = testConfiguration({
        NODE_ENV: 'production',
        DB_HOST: 'localhost'
    });

    assert.notEqual(result.status, 0);

    assert.match(
        result.stderr,
        /DB_SSL_CA_PATH is required/
    );

    pass('Production without CA certificate rejected');


    // Test 3: Remote database without CA certificate

    result = testConfiguration({
        NODE_ENV: 'development',
        DB_HOST: 'remote-database.invalid'
    });

    assert.notEqual(result.status, 0);

    assert.match(
        result.stderr,
        /DB_SSL_CA_PATH is required/
    );

    pass('Remote database without CA certificate rejected');


    // Test 4: Missing environment configuration

    result = testConfiguration({
        NODE_ENV: '',
        DB_HOST: 'localhost'
    });

    assert.notEqual(result.status, 0);

    assert.match(
        result.stderr,
        /DB_SSL_CA_PATH is required/
    );

    pass('Unspecified environment cannot bypass TLS verification');


    // Test 5: Invalid certificate path

    result = testConfiguration({
        NODE_ENV: 'production',
        DB_SSL_CA_PATH: './nonexistent-test-ca.pem'
    });

    assert.notEqual(result.status, 0);

    assert.match(result.stderr, /ENOENT/);

    pass('Invalid CA certificate path rejected');


    // Test 6: Actual database connectivity

    const [rows] = await pool.query(
        'SELECT 1 AS connected'
    );

    assert.equal(rows[0].connected, 1);

    pass('Database connection successful');


    // Test 7: Verify encrypted connection

    const connection = await pool.getConnection();

    try {

        const [cipher] = await connection.query(
            "SHOW SESSION STATUS LIKE 'Ssl_cipher'"
        );

        assert.ok(cipher[0]?.Value);

        pass('Database connection uses encryption');


        // Test 8: Verify TLS version

        const [version] = await connection.query(
            "SHOW SESSION STATUS LIKE 'Ssl_version'"
        );

        assert.ok(
            ['TLSv1.2', 'TLSv1.3'].includes(
                version[0]?.Value
            )
        );

        pass('Database uses TLS 1.2 or TLS 1.3');

        console.log(
            'TLS version:',
            version[0].Value
        );

        console.log(
            'SSL cipher:',
            cipher[0].Value
        );

    } finally {

        connection.release();

    }


    // Test 9: Verify database account

    const [account] = await pool.query(
        'SELECT CURRENT_USER() AS account'
    );

    assert.match(
        account[0].account,
        /^donorconnect_app@/
    );

    pass('Backend uses dedicated application account');


    // Test 10: Verify selected database

    const [database] = await pool.query(
        'SELECT DATABASE() AS database_name'
    );

    assert.equal(
        database[0].database_name,
        'donorconnect'
    );

    pass('Backend connects to correct database');


    console.log('');
    console.log('========================================');
    console.log(` ALL ${passed} DATABASE SECURITY TESTS PASSED`);
    console.log('========================================');

}

runTests()
    .catch(error => {

        console.error('[FAIL]', error.message);

        process.exitCode = 1;

    })
    .finally(async () => {

        await pool.end();

    });