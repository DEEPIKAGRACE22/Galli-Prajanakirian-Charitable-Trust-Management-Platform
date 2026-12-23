const assert = require('node:assert/strict');

const BASE_URL = 'http://127.0.0.1:3000/api';

let token;
let donorId;
let passed = 0;
let failed = 0;

// ========================================
// HTTP REQUEST HELPER
// ========================================

async function request(
    method,
    endpoint,
    body = undefined,
    authenticated = true
) {

    const headers = {
        'Content-Type': 'application/json'
    };

    if (authenticated && token) {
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

    const data = await response.json();

    return {
        status: response.status,
        body: data
    };
}

// ========================================
// TEST RUNNER
// ========================================

async function test(name, callback) {

    try {

        await callback();

        passed++;

        console.log(`[PASS] ${name}`);

    } catch (error) {

        failed++;

        console.log(`[FAIL] ${name}`);
        console.log(`       ${error.message}`);
    }
}

// ========================================
// MAIN INTEGRATION TEST
// ========================================

async function runTests() {

    console.log('\n========================================');
    console.log(' DONORCONNECT - DONOR INTEGRATION TESTS');
    console.log('========================================\n');

    const email = process.env.TEST_ADMIN_EMAIL;
    const password = process.env.TEST_ADMIN_PASSWORD;

    if (!email || !password) {

        throw new Error(
            'Test administrator credentials are missing'
        );
    }

    // ----------------------------------------
    // AUTHENTICATION
    // ----------------------------------------

    const login = await request(
        'POST',
        '/auth/login',
        { email, password },
        false
    );

    assert.equal(login.status, 200);

    token = login.body.data.access_token;

    assert.ok(token);

    console.log('[SETUP] Administrator authenticated\n');

    // Find an unused fictional test number

    let mobile;

    for (let number = 110; number <= 199; number++) {

        const candidate = `+12025550${number}`;

        const lookup = await request(
            'GET',
            `/donors?search=${encodeURIComponent(candidate)}`
        );

        assert.equal(lookup.status, 200);

        if (lookup.body.data.pagination.total === 0) {

            mobile = candidate;

            break;
        }
    }

    if (!mobile) {

        throw new Error(
            'No unused synthetic test numbers available'
        );
    }

    const donorBody = {
        full_name: 'Integration Test Donor',
        mobile,
        email: 'integration@example.invalid',
        category: 'TEST',
        notes: 'Automated integration testing'
    };

    try {

        // ----------------------------------------
        // TEST 1: HEALTH CHECK
        // ----------------------------------------

        await test('Backend health check', async () => {

            const result = await request(
                'GET',
                '/health',
                undefined,
                false
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.success, true);
        });

        // ----------------------------------------
        // TEST 2: CREATE DONOR
        // ----------------------------------------

        await test('Create donor', async () => {

            const result = await request(
                'POST',
                '/donors',
                donorBody
            );

            assert.equal(result.status, 201);

            donorId = result.body.data.donor.donor_id;

            assert.ok(donorId);

            assert.equal(
                result.body.data.donor.consent_status,
                'PENDING'
            );

            assert.equal(
                result.body.data.donor.status,
                'ACTIVE'
            );
        });

        if (!donorId) {

            throw new Error(
                'Donor creation failed; dependent tests stopped'
            );
        }

        // ----------------------------------------
        // TEST 3: DUPLICATE MOBILE
        // ----------------------------------------

        await test('Reject duplicate mobile', async () => {

            const result = await request(
                'POST',
                '/donors',
                donorBody
            );

            assert.equal(result.status, 409);
            assert.equal(result.body.code, 'DUPLICATE_MOBILE');
        });

        // ----------------------------------------
        // TEST 4: INVALID MOBILE
        // ----------------------------------------

        await test('Reject invalid mobile', async () => {

            const result = await request(
                'POST',
                '/donors',
                {
                    full_name: 'Invalid Donor',
                    mobile: '123'
                }
            );

            assert.equal(result.status, 400);
        });

        // ----------------------------------------
        // TEST 5: LIST DONORS
        // ----------------------------------------

        await test('Retrieve donor list', async () => {

            const result = await request(
                'GET',
                '/donors'
            );

            assert.equal(result.status, 200);

            assert.ok(
                Array.isArray(result.body.data.items)
            );
        });

        // ----------------------------------------
        // TEST 6: SEARCH
        // ----------------------------------------

        await test('Search donor by mobile', async () => {

            const result = await request(
                'GET',
                `/donors?search=${encodeURIComponent(mobile)}`
            );

            assert.equal(result.status, 200);

            assert.ok(
                result.body.data.items.some(
                    donor => donor.donor_id === donorId
                )
            );
        });

        // ----------------------------------------
        // TEST 7: FILTER
        // ----------------------------------------

        await test('Filter donors by category', async () => {

            const result = await request(
                'GET',
                '/donors?category=TEST'
            );

            assert.equal(result.status, 200);

            assert.ok(result.body.data.items.length > 0);

            assert.ok(
                result.body.data.items.every(
                    donor => donor.category === 'TEST'
                )
            );
        });

        // ----------------------------------------
        // TEST 8: PAGINATION
        // ----------------------------------------

        await test('Donor pagination', async () => {

            const result = await request(
                'GET',
                '/donors?page=1&limit=2'
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.pagination.limit,
                2
            );

            assert.ok(
                result.body.data.items.length <= 2
            );
        });

        // ----------------------------------------
        // TEST 9: GET INDIVIDUAL DONOR
        // ----------------------------------------

        await test('Retrieve individual donor', async () => {

            const result = await request(
                'GET',
                `/donors/${donorId}`
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.donor.donor_id,
                donorId
            );
        });

        // ----------------------------------------
        // TEST 10: UPDATE DONOR
        // ----------------------------------------

        await test('Update donor details', async () => {

            const result = await request(
                'PUT',
                `/donors/${donorId}`,
                {
                    full_name: 'Updated Integration Donor',
                    category: 'VOLUNTEER'
                }
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.donor.full_name,
                'Updated Integration Donor'
            );

            assert.equal(
                result.body.data.donor.category,
                'VOLUNTEER'
            );
        });

        // ----------------------------------------
        // TEST 11: PROTECT CONSENT
        // ----------------------------------------

        await test('Reject direct consent modification', async () => {

            const result = await request(
                'PUT',
                `/donors/${donorId}`,
                {
                    consent_status: 'OPTED_IN'
                }
            );

            assert.equal(result.status, 400);
        });

        // ----------------------------------------
        // TEST 12: DEACTIVATE
        // ----------------------------------------

        await test('Deactivate donor', async () => {

            const result = await request(
                'PATCH',
                `/donors/${donorId}/status`,
                {
                    status: 'INACTIVE'
                }
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.donor.status,
                'INACTIVE'
            );
        });

        // ----------------------------------------
        // TEST 13: EXCLUDE INACTIVE DONOR
        // ----------------------------------------

        await test('Exclude inactive donor from active list', async () => {

            const result = await request(
                'GET',
                `/donors?status=ACTIVE&search=${encodeURIComponent(mobile)}`
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.pagination.total,
                0
            );
        });

        // ----------------------------------------
        // TEST 14: REACTIVATE
        // ----------------------------------------

        await test('Reactivate donor', async () => {

            const result = await request(
                'PATCH',
                `/donors/${donorId}/status`,
                {
                    status: 'ACTIVE'
                }
            );

            assert.equal(result.status, 200);

            assert.equal(
                result.body.data.donor.status,
                'ACTIVE'
            );

            assert.equal(
                result.body.data.donor.consent_status,
                'PENDING'
            );
        });

        // ----------------------------------------
        // TEST 15: INVALID STATUS
        // ----------------------------------------

        await test('Reject invalid donor status', async () => {

            const result = await request(
                'PATCH',
                `/donors/${donorId}/status`,
                {
                    status: 'DELETED'
                }
            );

            assert.equal(result.status, 400);
        });

        // ----------------------------------------
        // TEST 16: INVALID ID
        // ----------------------------------------

        await test('Reject invalid donor ID', async () => {

            const result = await request(
                'GET',
                '/donors/abc'
            );

            assert.equal(result.status, 400);
        });

        // ----------------------------------------
        // TEST 17: NONEXISTENT DONOR
        // ----------------------------------------

        await test('Reject nonexistent donor', async () => {

            const result = await request(
                'GET',
                '/donors/4294967295'
            );

            assert.equal(result.status, 404);
        });

        // ----------------------------------------
        // TEST 18: UNAUTHORIZED ACCESS
        // ----------------------------------------

        await test('Reject unauthorized donor access', async () => {

            const result = await request(
                'GET',
                '/donors',
                undefined,
                false
            );

            assert.equal(result.status, 401);
        });

        // ----------------------------------------
        // TEST 19: INVALID PAGINATION
        // ----------------------------------------

        await test('Reject invalid pagination', async () => {

            const result = await request(
                'GET',
                '/donors?limit=500'
            );

            assert.equal(result.status, 400);
        });

        // ----------------------------------------
        // TEST 20: EMPTY UPDATE
        // ----------------------------------------

        await test('Reject empty donor update', async () => {

            const result = await request(
                'PUT',
                `/donors/${donorId}`,
                {}
            );

            assert.equal(result.status, 400);
        });

    } finally {

        // Deactivate the synthetic donor after testing

        if (donorId) {

            const cleanup = await request(
                'PATCH',
                `/donors/${donorId}/status`,
                {
                    status: 'INACTIVE'
                }
            );

            if (cleanup.status === 200) {

                console.log(
                    '\n[CLEANUP] Synthetic test donor deactivated'
                );

            } else {

                failed++;

                console.log(
                    '\n[FAIL] Test donor cleanup failed'
                );
            }
        }

        // ----------------------------------------
        // FINAL TEST SUMMARY
        // ----------------------------------------

        console.log('\n========================================');
        console.log(' TEST SUMMARY');
        console.log('========================================');

        console.log(`Passed: ${passed}`);
        console.log(`Failed: ${failed}`);

        console.log(`Total:  ${passed + failed}`);

        if (failed === 0 && passed === 20) {

            console.log('\nALL DONOR API TESTS PASSED');

        } else {

            console.log('\nDONOR API TESTS FAILED OR INCOMPLETE');

            process.exitCode = 1;
        }
    }
}

runTests().catch(error => {

    console.error('\nTest execution failed:', error.message);

    process.exitCode = 1;
});