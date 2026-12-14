require('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

const { pool } = require('../src/config/database');

const BASE_URL = 'http:' + '//127.0.0.1:3000/api';

const email = process.env.TEST_ADMIN_EMAIL;
const password = process.env.TEST_ADMIN_PASSWORD;

let passed = 0;

const activeTokens = new Set();

function pass(message) {
    passed++;
    console.log(`[PASS] ${message}`);
}

async function request(method, endpoint, token, body) {

    const headers = {
        'Content-Type': 'application/json'
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
        `${BASE_URL}${endpoint}`,
        {
            method,
            headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
            signal: AbortSignal.timeout(10000)
        }
    );

    return {
        status: response.status,
        body: await response.json()
    };
}

async function login() {

    const result = await request(
        'POST',
        '/auth/login',
        null,
        { email, password }
    );

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);

    const token = result.body.data.access_token;

    assert.ok(token);

    activeTokens.add(token);

    return result.body.data;
}

async function runTests() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Run these tests only in development mode'
        );
    }

    if (!email || !password) {
        throw new Error(
            'Test administrator credentials are required'
        );
    }

    console.log('');
    console.log('========================================');
    console.log(' DONORCONNECT AUTHENTICATION TESTS');
    console.log('========================================');
    console.log('');

    // Test 1: First login

    const sessionA = await login();

    const tokenA = sessionA.access_token;

    pass('First administrator login successful');


    // Test 2: Second login

    const sessionB = await login();

    const tokenB = sessionB.access_token;

    pass('Second administrator login successful');


    // Test 3: Unique tokens

    assert.notEqual(tokenA, tokenB);

    pass('Separate login sessions generate unique tokens');


    // Test 4: Unique JWT identifiers

    const decodedA = jwt.decode(tokenA);
    const decodedB = jwt.decode(tokenB);

    assert.ok(decodedA.jti);
    assert.ok(decodedB.jti);

    assert.notEqual(decodedA.jti, decodedB.jti);

    pass('JWT identifiers are unique');


    // Test 5: Session A profile

    let result = await request(
        'GET',
        '/auth/me',
        tokenA
    );

    assert.equal(result.status, 200);

    pass('Session A can access administrator profile');


    // Test 6: Session B profile

    result = await request(
        'GET',
        '/auth/me',
        tokenB
    );

    assert.equal(result.status, 200);

    pass('Session B can access administrator profile');


    // Test 7: Protected donor endpoint

    result = await request(
        'GET',
        '/donors',
        tokenA
    );

    assert.equal(result.status, 200);

    pass('Valid token can access protected donor endpoint');


    // Test 8: Missing token

    result = await request(
        'GET',
        '/auth/me'
    );

    assert.equal(result.status, 401);

    pass('Missing authentication token rejected');


    // Test 9: Invalid token

    result = await request(
        'GET',
        '/auth/me',
        'invalid-test-token'
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'INVALID_TOKEN');

    pass('Invalid authentication token rejected');


    // Test 10: Logout session A

    result = await request(
        'POST',
        '/auth/logout',
        tokenA
    );

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);

    activeTokens.delete(tokenA);

    pass('Session A securely logged out');


    // Test 11: Verify revocation in MySQL

    const tokenHash = crypto
        .createHash('sha256')
        .update(tokenA)
        .digest('hex');

    const [rows] = await pool.execute(
        `SELECT token_hash, admin_id, expires_at
         FROM revoked_tokens
         WHERE token_hash = ?`,
        [tokenHash]
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].token_hash, tokenHash);

    assert.equal(
        rows[0].admin_id,
        sessionA.admin.admin_id
    );

    pass('Revoked token hash stored in MySQL');


    // Test 12: Revoked token rejected

    result = await request(
        'GET',
        '/auth/me',
        tokenA
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'TOKEN_REVOKED');

    pass('Revoked token cannot access administrator profile');


    // Test 13: Revoked token cannot access donors

    result = await request(
        'GET',
        '/donors',
        tokenA
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'TOKEN_REVOKED');

    pass('Revoked token cannot access donor records');


    // Test 14: Other session remains active

    result = await request(
        'GET',
        '/auth/me',
        tokenB
    );

    assert.equal(result.status, 200);

    pass('Logging out session A does not affect session B');


    // Test 15: Repeated logout rejected

    result = await request(
        'POST',
        '/auth/logout',
        tokenA
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'TOKEN_REVOKED');

    pass('Repeated logout with revoked token rejected');


    // Test 16: Expired token

    const expiredToken = jwt.sign(
        {
            admin_id: sessionA.admin.admin_id,
            role: sessionA.admin.role
        },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            issuer: 'donorconnect',
            audience: 'donorconnect-admin',
            jwtid: crypto.randomUUID(),
            expiresIn: -60
        }
    );

    result = await request(
        'GET',
        '/auth/me',
        expiredToken
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'TOKEN_EXPIRED');

    pass('Expired authentication token rejected');


    // Test 17: Invalid signature

    const invalidSignatureToken = jwt.sign(
        {
            admin_id: sessionA.admin.admin_id,
            role: sessionA.admin.role
        },
        crypto.randomBytes(64).toString('hex'),
        {
            algorithm: 'HS256',
            issuer: 'donorconnect',
            audience: 'donorconnect-admin',
            expiresIn: '1h'
        }
    );

    result = await request(
        'GET',
        '/auth/me',
        invalidSignatureToken
    );

    assert.equal(result.status, 401);
    assert.equal(result.body.code, 'INVALID_TOKEN');

    pass('Token with invalid signature rejected');


    // Test 18: Login after logout

    const sessionC = await login();

    const tokenC = sessionC.access_token;

    assert.notEqual(tokenC, tokenA);
    assert.notEqual(tokenC, tokenB);

    result = await request(
        'GET',
        '/auth/me',
        tokenC
    );

    assert.equal(result.status, 200);

    pass('Administrator can log in again after logout');


    // Test 19: Logout session B

    result = await request(
        'POST',
        '/auth/logout',
        tokenB
    );

    assert.equal(result.status, 200);

    activeTokens.delete(tokenB);

    pass('Session B securely logged out');


    // Test 20: Logout session C

    result = await request(
        'POST',
        '/auth/logout',
        tokenC
    );

    assert.equal(result.status, 200);

    activeTokens.delete(tokenC);

    pass('Session C securely logged out');


    console.log('');
    console.log('========================================');
    console.log(` ALL ${passed} AUTHENTICATION TESTS PASSED`);
    console.log('========================================');

}

runTests()
    .catch(error => {

        console.error('');
        console.error('[FAIL]', error.message);

        process.exitCode = 1;

    })
    .finally(async () => {

        for (const token of activeTokens) {

            try {

                const result = await request(
                    'POST',
                    '/auth/logout',
                    token
                );

                if (result.status !== 200) {
                    console.warn('Test session cleanup unsuccessful');
                    process.exitCode = 1;
                }

            } catch {

                console.warn('Test session cleanup unsuccessful');
                process.exitCode = 1;

            }

        }

        await pool.end();

    });