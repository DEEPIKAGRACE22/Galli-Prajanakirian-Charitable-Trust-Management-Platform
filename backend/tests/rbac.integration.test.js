require('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');

const BASE_URL = 'http:' + '//127.0.0.1:3000/api';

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

async function login(email, password, expectedRole) {

    const result = await request(
        'POST',
        '/auth/login',
        null,
        { email, password }
    );

    assert.equal(
        result.status,
        200,
        `Login failed for ${expectedRole}`
    );

    assert.equal(result.body.success, true);

    const token = result.body.data.access_token;

    assert.ok(token);

    activeTokens.add(token);

    assert.equal(
        result.body.data.admin.role,
        expectedRole
    );

    return token;
}

async function expectStatus(
    method,
    endpoint,
    token,
    expectedStatus,
    message,
    body
) {

    const result = await request(
        method,
        endpoint,
        token,
        body
    );

    assert.equal(
        result.status,
        expectedStatus,
        message
    );

    if (expectedStatus === 403) {
        assert.equal(result.body.code, 'FORBIDDEN');
    }

    pass(message);
}

async function runTests() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Run tests only in development mode'
        );
    }

    const adminPassword =
        process.env.TEST_ADMIN_PASSWORD;

    const staffPassword =
        process.env.TEST_STAFF_PASSWORD;

    if (!adminPassword || !staffPassword) {
        throw new Error(
            'Both test account passwords are required'
        );
    }

    console.log('');
    console.log('========================================');
    console.log(' DONORCONNECT ROLE-BASED ACCESS TESTS');
    console.log('========================================');
    console.log('');

    // Test 1: Administrator login

    const adminToken = await login(
        'admin@donorconnect.test',
        adminPassword,
        'ADMIN'
    );

    pass('Administrator login successful');


    // Test 2: Staff login

    const staffToken = await login(
        'staff@donorconnect.test',
        staffPassword,
        'STAFF'
    );

    pass('Staff login successful');


    // Tests 3-4: Profile access

    await expectStatus(
        'GET', '/auth/me', adminToken, 200,
        'Administrator can access own profile'
    );

    await expectStatus(
        'GET', '/auth/me', staffToken, 200,
        'Staff can access own profile'
    );


    // Tests 5-7: Administrator permissions

    await expectStatus(
        'GET', '/donors', adminToken, 200,
        'Administrator can access donors'
    );

    await expectStatus(
        'GET', '/groups', adminToken, 200,
        'Administrator can access donor groups'
    );

    await expectStatus(
        'GET', '/campaigns', adminToken, 200,
        'Administrator can access campaigns'
    );


    // Tests 8-10: Staff read restrictions

    await expectStatus(
        'GET', '/donors', staffToken, 403,
        'Staff cannot access donor records'
    );

    await expectStatus(
        'GET', '/groups', staffToken, 403,
        'Staff cannot access donor groups'
    );

    await expectStatus(
        'GET', '/campaigns', staffToken, 403,
        'Staff cannot access campaigns'
    );


    // Tests 11-14: Staff donor restrictions

    await expectStatus(
        'POST', '/donors', staffToken, 403,
        'Staff cannot create donors',
        {}
    );

    await expectStatus(
        'PUT', '/donors/1', staffToken, 403,
        'Staff cannot update donors',
        {}
    );

    await expectStatus(
        'PATCH', '/donors/1/status', staffToken, 403,
        'Staff cannot change donor status',
        {}
    );

    await expectStatus(
        'PATCH', '/donors/1/consent', staffToken, 403,
        'Staff cannot modify donor consent',
        {}
    );


    // Tests 15-18: Staff group restrictions

    await expectStatus(
        'POST', '/groups', staffToken, 403,
        'Staff cannot create donor groups',
        {}
    );

    await expectStatus(
        'PUT', '/groups/1', staffToken, 403,
        'Staff cannot update donor groups',
        {}
    );

    await expectStatus(
        'POST', '/groups/1/members', staffToken, 403,
        'Staff cannot add group members',
        {}
    );

    await expectStatus(
        'DELETE', '/groups/1/members/4294967295',
        staffToken, 403,
        'Staff cannot remove group members'
    );


    // Tests 19-21: Staff campaign restrictions

    await expectStatus(
        'POST', '/campaigns', staffToken, 403,
        'Staff cannot create campaigns',
        {}
    );

    await expectStatus(
        'PUT', '/campaigns/1', staffToken, 403,
        'Staff cannot update campaigns',
        {}
    );

    await expectStatus(
        'PATCH', '/campaigns/1/status', staffToken, 403,
        'Staff cannot change campaign status',
        {}
    );


    // Tests 22-24: Unauthenticated access

    await expectStatus(
        'GET', '/donors', null, 401,
        'Unauthenticated donor access rejected'
    );

    await expectStatus(
        'GET', '/groups', null, 401,
        'Unauthenticated group access rejected'
    );

    await expectStatus(
        'GET', '/campaigns', null, 401,
        'Unauthenticated campaign access rejected'
    );


    // Test 25: Staff logout

    await expectStatus(
        'POST', '/auth/logout', staffToken, 200,
        'Staff can securely log out'
    );

    activeTokens.delete(staffToken);


    // Test 26: Revoked staff token

    await expectStatus(
        'GET', '/auth/me', staffToken, 401,
        'Revoked staff token rejected'
    );


    // Test 27: Administrator session unaffected

    await expectStatus(
        'GET', '/auth/me', adminToken, 200,
        'Staff logout does not affect administrator'
    );


    // Test 28: Administrator logout

    await expectStatus(
        'POST', '/auth/logout', adminToken, 200,
        'Administrator can securely log out'
    );

    activeTokens.delete(adminToken);

    console.log('');
    console.log('========================================');
    console.log(` ALL ${passed} RBAC TESTS PASSED`);
    console.log('========================================');
}

runTests()
    .catch(error => {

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
                    console.warn('Session cleanup unsuccessful');
                    process.exitCode = 1;
                }

            } catch {

                console.warn('Session cleanup unsuccessful');

                process.exitCode = 1;

            }
        }
    });