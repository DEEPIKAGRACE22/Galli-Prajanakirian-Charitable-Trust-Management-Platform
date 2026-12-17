const assert = require('node:assert/strict');

const BASE_URL = 'http://127.0.0.1:3000/api';

const {
    TEST_ADMIN_EMAIL,
    TEST_ADMIN_PASSWORD
} = process.env;

let token;
let groupId;
let donorId;
let passed = 0;

// ========================================
// API REQUEST HELPER
// ========================================

async function request(
    method,
    endpoint,
    body,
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
                : JSON.stringify(body)
        }
    );

    const data = await response.json();

    return {
        status: response.status,
        body: data
    };
}

// ========================================
// TEST HELPERS
// ========================================

function pass(message) {

    passed++;

    console.log(`[PASS] ${message}`);
}

function expectStatus(result, expected) {

    assert.equal(
        result.status,
        expected,
        result.body.message
    );

    assert.equal(
        result.body.success,
        expected >= 200 && expected < 300
    );
}

function expectError(result, status, code) {

    expectStatus(result, status);

    assert.equal(
        result.body.code,
        code
    );
}

// ========================================
// FIND UNUSED SYNTHETIC MOBILE NUMBER
// ========================================

async function findAvailableMobile() {

    for (let number = 110; number <= 199; number++) {

        const mobile =
            `+12025550${String(number).padStart(3, '0')}`;

        const result = await request(
            'GET',
            `/donors?search=${encodeURIComponent(mobile)}`
        );

        expectStatus(result, 200);

        if (result.body.data.pagination.total === 0) {
            return mobile;
        }
    }

    throw new Error(
        'No unused synthetic mobile numbers available'
    );
}

// ========================================
// MAIN TEST SUITE
// ========================================

async function runTests() {

    console.log('\n========================================');
    console.log('DONORCONNECT GROUP AND CONSENT TESTS');
    console.log('========================================\n');

    if (!TEST_ADMIN_EMAIL || !TEST_ADMIN_PASSWORD) {

        throw new Error(
            'Test administrator credentials are required'
        );
    }

    // Authenticate

    const login = await request(
        'POST',
        '/auth/login',
        {
            email: TEST_ADMIN_EMAIL,
            password: TEST_ADMIN_PASSWORD
        },
        false
    );

    expectStatus(login, 200);

    token = login.body.data.access_token;

    assert.ok(token);

    // Create isolated synthetic test donor

    const mobile = await findAvailableMobile();

    const donor = await request(
        'POST',
        '/donors',
        {
            full_name: 'Group Integration Test Donor',
            mobile,
            email: 'group-test@example.invalid',
            category: 'TEST',
            notes: 'Synthetic integration test contact'
        }
    );

    expectStatus(donor, 201);

    donorId = donor.body.data.donor.donor_id;

    const groupName =
        `Integration Test Group ${Date.now()}`;

    // ========================================
    // TEST 1 - CREATE GROUP
    // ========================================

    const created = await request(
        'POST',
        '/groups',
        {
            group_name: groupName,
            description: 'Synthetic integration test'
        }
    );

    expectStatus(created, 201);

    groupId = created.body.data.group.group_id;

    assert.equal(
        created.body.data.group.member_count,
        0
    );

    pass('Create donor group');

    // ========================================
    // TEST 2 - DUPLICATE GROUP
    // ========================================

    const duplicate = await request(
        'POST',
        '/groups',
        {
            group_name: groupName
        }
    );

    expectError(
        duplicate,
        409,
        'DUPLICATE_GROUP'
    );

    pass('Reject duplicate group name');

    // ========================================
    // TEST 3 - GET GROUP
    // ========================================

    const group = await request(
        'GET',
        `/groups/${groupId}`
    );

    expectStatus(group, 200);

    assert.equal(
        group.body.data.group.group_id,
        groupId
    );

    pass('Retrieve individual group');

    // ========================================
    // TEST 4 - SEARCH GROUP
    // ========================================

    const search = await request(
        'GET',
        `/groups?search=${encodeURIComponent(groupName)}`
    );

    expectStatus(search, 200);

    assert.ok(
        search.body.data.items.some(
            item => item.group_id === groupId
        )
    );

    pass('Search donor groups');

    // ========================================
    // TEST 5 - UPDATE GROUP
    // ========================================

    const updated = await request(
        'PUT',
        `/groups/${groupId}`,
        {
            description: 'Updated integration test group'
        }
    );

    expectStatus(updated, 200);

    assert.equal(
        updated.body.data.group.description,
        'Updated integration test group'
    );

    pass('Update group details');

    // ========================================
    // TEST 6 - ADD DONOR
    // ========================================

    const added = await request(
        'POST',
        `/groups/${groupId}/members`,
        {
            donor_ids: [donorId]
        }
    );

    expectStatus(added, 201);

    assert.equal(
        added.body.data.added_count,
        1
    );

    pass('Add donor to group');

    // ========================================
    // TEST 7 - PREVENT DUPLICATE MEMBERSHIP
    // ========================================

    const repeated = await request(
        'POST',
        `/groups/${groupId}/members`,
        {
            donor_ids: [donorId]
        }
    );

    expectStatus(repeated, 200);

    assert.equal(
        repeated.body.data.added_count,
        0
    );

    assert.equal(
        repeated.body.data.already_member_count,
        1
    );

    pass('Prevent duplicate group membership');

    // ========================================
    // TEST 8 - VIEW GROUP MEMBERS
    // ========================================

    const members = await request(
        'GET',
        `/groups/${groupId}/members`
    );

    expectStatus(members, 200);

    assert.equal(
        members.body.data.pagination.total,
        1
    );

    assert.equal(
        members.body.data.items[0].donor_id,
        donorId
    );

    pass('Retrieve group members');

    // ========================================
    // TEST 9 - PENDING DONOR NOT ELIGIBLE
    // ========================================

    assert.equal(
        members.body.data.items[0].eligible_for_whatsapp,
        false
    );

    pass('Pending donor excluded from messaging');

    // ========================================
    // TEST 10 - OPT-IN WITHOUT EVIDENCE
    // ========================================

    const invalidConsent = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_IN'
        }
    );

    expectError(
        invalidConsent,
        400,
        'VALIDATION_ERROR'
    );

    pass('Reject opt-in without consent evidence');

    // ========================================
    // TEST 11 - RECORD CONSENT
    // ========================================

    const optedIn = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_IN',
            consent_source: 'Synthetic consent TEST-001'
        }
    );

    expectStatus(optedIn, 200);

    assert.equal(
        optedIn.body.data.donor.consent_status,
        'OPTED_IN'
    );

    assert.ok(
        optedIn.body.data.donor.consent_recorded_at
    );

    pass('Record donor consent');

    // ========================================
    // TEST 12 - VERIFY ELIGIBILITY
    // ========================================

    const eligible = await request(
        'GET',
        `/groups/${groupId}/members`
    );

    expectStatus(eligible, 200);

    assert.equal(
        eligible.body.data.items[0].eligible_for_whatsapp,
        true
    );

    assert.equal(
        eligible.body.data.group.eligible_member_count,
        1
    );

    pass('Active opted-in donor becomes eligible');

    // ========================================
    // TEST 13 - WITHDRAW CONSENT
    // ========================================

    const optedOut = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_OUT'
        }
    );

    expectStatus(optedOut, 200);

    assert.equal(
        optedOut.body.data.donor.consent_status,
        'OPTED_OUT'
    );

    assert.ok(
        optedOut.body.data.donor.opted_out_at
    );

    pass('Withdraw donor consent');

    // ========================================
    // TEST 14 - OPTED-OUT DONOR EXCLUDED
    // ========================================

    const excluded = await request(
        'GET',
        `/groups/${groupId}/members`
    );

    expectStatus(excluded, 200);

    assert.equal(
        excluded.body.data.items[0].eligible_for_whatsapp,
        false
    );

    assert.equal(
        excluded.body.data.group.eligible_member_count,
        0
    );

    pass('Opted-out donor immediately becomes ineligible');

    // ========================================
    // TEST 15 - RECONSENT PROTECTION
    // ========================================

    const invalidReconsent = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_IN',
            consent_source: 'Synthetic consent TEST-002'
        }
    );

    expectError(
        invalidReconsent,
        409,
        'RECONSENT_REQUIRED'
    );

    pass('Reject re-consent without reconfirmation');

    // ========================================
    // TEST 16 - REUSED CONSENT EVIDENCE
    // ========================================

    const reusedConsent = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_IN',
            consent_source: 'Synthetic consent TEST-001',
            reconfirm_consent: true
        }
    );

    expectError(
        reusedConsent,
        409,
        'FRESH_CONSENT_REQUIRED'
    );

    pass('Reject reused consent evidence');

    // ========================================
    // TEST 17 - FRESH CONSENT
    // ========================================

    const freshConsent = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_IN',
            consent_source: 'Synthetic consent TEST-002',
            reconfirm_consent: true
        }
    );

    expectStatus(freshConsent, 200);

    assert.equal(
        freshConsent.body.data.donor.consent_status,
        'OPTED_IN'
    );

    pass('Accept fresh consent with reconfirmation');

    // ========================================
    // TEST 18 - DEACTIVATE DONOR
    // ========================================

    const inactive = await request(
        'PATCH',
        `/donors/${donorId}/status`,
        {
            status: 'INACTIVE'
        }
    );

    expectStatus(inactive, 200);

    assert.equal(
        inactive.body.data.donor.status,
        'INACTIVE'
    );

    assert.equal(
        inactive.body.data.donor.consent_status,
        'OPTED_IN'
    );

    const inactiveMembers = await request(
        'GET',
        `/groups/${groupId}/members`
    );

    expectStatus(inactiveMembers, 200);

    assert.equal(
        inactiveMembers.body.data.items[0].eligible_for_whatsapp,
        false
    );

    pass('Inactive donor excluded despite consent');

    // ========================================
    // TEST 19 - REMOVE GROUP MEMBER
    // ========================================

    const removed = await request(
        'DELETE',
        `/groups/${groupId}/members/${donorId}`
    );

    expectStatus(removed, 200);

    assert.equal(
        removed.body.data.removed,
        true
    );

    assert.equal(
        removed.body.data.group.member_count,
        0
    );

    pass('Remove donor from group');

    // ========================================
    // TEST 20 - PRESERVE DONOR RECORD
    // ========================================

    const preserved = await request(
        'GET',
        `/donors/${donorId}`
    );

    expectStatus(preserved, 200);

    assert.equal(
        preserved.body.data.donor.donor_id,
        donorId
    );

    pass('Original donor record remains available');

    // ========================================
    // TEST 21 - UNAUTHORIZED GROUP ACCESS
    // ========================================

    const unauthorized = await request(
        'GET',
        '/groups',
        undefined,
        false
    );

    expectError(
        unauthorized,
        401,
        'UNAUTHORIZED'
    );

    pass('Reject unauthorized group access');

    // ========================================
    // TEST 22 - UNAUTHORIZED CONSENT UPDATE
    // ========================================

    const unauthorizedConsent = await request(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_OUT'
        },
        false
    );

    expectError(
        unauthorizedConsent,
        401,
        'UNAUTHORIZED'
    );

    pass('Reject unauthorized consent modification');

    // ========================================
    // TEST 23 - NONEXISTENT GROUP
    // ========================================

    const missingGroup = await request(
        'GET',
        '/groups/4294967295'
    );

    expectError(
        missingGroup,
        404,
        'GROUP_NOT_FOUND'
    );

    pass('Reject nonexistent group');

    // ========================================
    // TEST 24 - INVALID GROUP ID
    // ========================================

    const invalidGroup = await request(
        'GET',
        '/groups/abc'
    );

    expectError(
        invalidGroup,
        400,
        'VALIDATION_ERROR'
    );

    pass('Reject invalid group ID');

    // ========================================
    // TEST 25 - EMPTY MEMBER REQUEST
    // ========================================

    const emptyMembers = await request(
        'POST',
        `/groups/${groupId}/members`,
        {
            donor_ids: []
        }
    );

    expectError(
        emptyMembers,
        400,
        'VALIDATION_ERROR'
    );

    pass('Reject empty member request');
}

// ========================================
// CLEANUP SYNTHETIC TEST DATA
// ========================================

async function cleanup() {

    if (!token || !donorId) {
        return;
    }

    console.log('\nCleaning up synthetic test data...');

    let cleanupFailed = false;

    async function cleanupRequest(
        method,
        endpoint,
        body
    ) {

        try {

            const result = await request(
                method,
                endpoint,
                body
            );

            expectStatus(result, 200);

        } catch (error) {

            cleanupFailed = true;

            console.error(
                '[CLEANUP FAILED]',
                error.message
            );
        }
    }

    // Withdraw synthetic consent

    await cleanupRequest(
        'PATCH',
        `/donors/${donorId}/consent`,
        {
            consent_status: 'OPTED_OUT'
        }
    );

    // Deactivate synthetic donor

    await cleanupRequest(
        'PATCH',
        `/donors/${donorId}/status`,
        {
            status: 'INACTIVE'
        }
    );

    // Remove synthetic group membership

    if (groupId) {

        await cleanupRequest(
            'DELETE',
            `/groups/${groupId}/members/${donorId}`
        );
    }

    if (cleanupFailed) {

        throw new Error(
            'Synthetic data cleanup was incomplete'
        );
    }

    console.log(
        'Synthetic donor opted out and deactivated.'
    );

    console.log(
        'Synthetic group membership removed.'
    );
}

// ========================================
// EXECUTE TEST SUITE
// ========================================

async function main() {

    let failed = false;

    try {

        await runTests();

    } catch (error) {

        failed = true;

        console.error(
            '\n[FAIL]',
            error.message
        );

    } finally {

        try {

            await cleanup();

        } catch (error) {

            failed = true;

            console.error(
                '\n[CLEANUP FAILED]',
                error.message
            );
        }
    }

    console.log('\n========================================');

    if (failed) {

        console.log(
            `${passed}/25 TESTS PASSED — CHECK ERRORS`
        );

        process.exitCode = 1;

    } else {

        console.log(
            `ALL ${passed} GROUP AND CONSENT TESTS PASSED`
        );
    }

    console.log('========================================\n');
}

main();