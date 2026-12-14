require('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');

const BASE_URL = 'http:' + '//127.0.0.1:3000/api';

const APPROVED_URL = 'https:' + '//example.invalid/donate';

const UNAPPROVED_URL = 'https:' + '//unapproved.invalid/donate';

const email = process.env.TEST_ADMIN_EMAIL;
const password = process.env.TEST_ADMIN_PASSWORD;

let token;
let passed = 0;

const createdCampaigns = [];

const uniqueId = Date.now();

function dateOffset(days) {

    const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());

    const date = new Date(today + 'T00:00:00Z');

    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
}

async function request(method, path, body, authenticated = true) {

    const headers = {
        'Content-Type': 'application/json'
    };

    if (authenticated && token) {
        headers.Authorization = 'Bearer ' + token;
    }

    const response = await fetch(BASE_URL + path, {
        method,
        headers,
        body: body === undefined
            ? undefined
            : JSON.stringify(body),
        signal: AbortSignal.timeout(10000)
    });

    const data = await response.json();

    return {
        status: response.status,
        body: data
    };
}

function check(name, result, expectedStatus, expectedCode) {

    assert.equal(
        result.status,
        expectedStatus,
        name + ': unexpected HTTP status'
    );

    assert.equal(
        result.body.success,
        expectedStatus < 400,
        name + ': unexpected success value'
    );

    if (expectedCode) {

        assert.equal(
            result.body.code,
            expectedCode,
            name + ': unexpected error code'
        );

    }

    console.log('[PASS] ' + name);

    passed++;
}

function campaignData(name, start = -1, end = 10) {

    return {
        title: name + ' ' + uniqueId,
        description: 'Synthetic campaign integration test',
        campaign_type: 'FESTIVAL',
        start_date: dateOffset(start),
        end_date: dateOffset(end),
        donation_info_url: APPROVED_URL
    };
}

async function createCampaign(data) {

    const result = await request(
        'POST',
        '/campaigns',
        data
    );

    if (result.status === 201) {

        const id = result.body.data.campaign.campaign_id;

        createdCampaigns.push(id);

    }

    return result;
}

async function cleanup() {

    console.log('\nCleaning up synthetic campaigns...');

    let failed = false;

    for (const id of createdCampaigns) {

        try {

            const result = await request(
                'GET',
                '/campaigns/' + id
            );

            assert.equal(result.status, 200);

            const status = result.body.data.campaign.status;

            if (status === 'DRAFT' || status === 'ACTIVE') {

                const cancelled = await request(
                    'PATCH',
                    '/campaigns/' + id + '/status',
                    { status: 'CANCELLED' }
                );

                assert.equal(cancelled.status, 200);

                assert.equal(
                    cancelled.body.data.campaign.status,
                    'CANCELLED'
                );

                console.log(
                    '[CLEANUP] Campaign ' + id + ' cancelled'
                );

            } else {

                console.log(
                    '[CLEANUP] Campaign ' + id +
                    ' already closed'
                );

            }

        } catch (error) {

            failed = true;

            console.error(
                '[CLEANUP FAILED] Campaign ' + id,
                error.message
            );

        }

    }

    if (failed) {
        throw new Error('Campaign cleanup incomplete');
    }

}

async function runTests() {

    if (!email || !password) {

        throw new Error(
            'TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD are required'
        );

    }

    if (process.env.NODE_ENV !== 'development') {

        throw new Error(
            'Campaign tests must run in development mode'
        );

    }

    console.log('====================================');
    console.log('DONORCONNECT CAMPAIGN INTEGRATION TEST');
    console.log('====================================\n');

    // TEST 1: Authentication

    let result = await request(
        'POST',
        '/auth/login',
        { email, password },
        false
    );

    assert.equal(result.status, 200);

    token = result.body.data.access_token;

    assert.ok(token);

    check('Administrator login', result, 200);

    // TEST 2: Create campaign

    result = await createCampaign(
        campaignData('Integration Campaign')
    );

    check('Create campaign', result, 201);

    const campaign = result.body.data.campaign;
    const id = campaign.campaign_id;

    // TEST 3: Default status

    assert.equal(campaign.status, 'DRAFT');

    console.log('[PASS] Default campaign status is DRAFT');
    passed++;

    // TEST 4: Retrieve campaign

    result = await request(
        'GET',
        '/campaigns/' + id
    );

    assert.equal(
        result.body.data.campaign.campaign_id,
        id
    );

    check('Retrieve campaign by ID', result, 200);

    // TEST 5: List campaigns

    result = await request('GET', '/campaigns');

    assert.ok(Array.isArray(result.body.data.items));

    check('List campaigns', result, 200);

    // TEST 6: Search

    result = await request(
        'GET',
        '/campaigns?search=' +
        encodeURIComponent('Integration Campaign ' + uniqueId)
    );

    assert.ok(
        result.body.data.items.some(
            item => item.campaign_id === id
        )
    );

    check('Search campaigns', result, 200);

    // TEST 7: Filter campaign type

    result = await request(
        'GET',
        '/campaigns?campaign_type=FESTIVAL&search=' +
        uniqueId
    );

    assert.ok(
        result.body.data.items.some(
            item => item.campaign_id === id
        )
    );

    assert.ok(
        result.body.data.items.every(
            item => item.campaign_type === 'FESTIVAL'
        )
    );

    check('Filter campaign type', result, 200);

    // TEST 8: Filter campaign status

    result = await request(
        'GET',
        '/campaigns?status=DRAFT&search=' + uniqueId
    );

    assert.ok(
        result.body.data.items.some(
            item => item.campaign_id === id
        )
    );

    assert.ok(
        result.body.data.items.every(
            item => item.status === 'DRAFT'
        )
    );

    check('Filter campaign status', result, 200);

    // TEST 9: Pagination

    result = await request(
        'GET',
        '/campaigns?page=1&limit=1'
    );

    assert.equal(result.body.data.pagination.page, 1);
    assert.equal(result.body.data.pagination.limit, 1);
    assert.equal(result.body.data.items.length, 1);

    check('Campaign pagination', result, 200);

    // TEST 10: Update campaign

    const updatedTitle = 'Updated Campaign ' + uniqueId;

    result = await request(
        'PUT',
        '/campaigns/' + id,
        {
            title: updatedTitle,
            description: 'Updated synthetic description'
        }
    );

    assert.equal(
        result.body.data.campaign.title,
        updatedTitle
    );

    check('Update campaign', result, 200);

    // TEST 11: Invalid date range

    result = await createCampaign(
        campaignData('Invalid Dates', 10, -1)
    );

    check(
        'Reject invalid date range',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 12: Invalid calendar date

    result = await createCampaign({
        ...campaignData('Invalid Calendar Date'),
        start_date: '2026-02-30'
    });

    check(
        'Reject invalid calendar date',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 13: Invalid campaign type

    result = await createCampaign({
        ...campaignData('Invalid Type'),
        campaign_type: 'UNKNOWN'
    });

    check(
        'Reject invalid campaign type',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 14: Empty update

    result = await request(
        'PUT',
        '/campaigns/' + id,
        {}
    );

    check(
        'Reject empty campaign update',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 15: Invalid partial date update

    result = await request(
        'PUT',
        '/campaigns/' + id,
        { end_date: dateOffset(-10) }
    );

    check(
        'Reject invalid partial date update',
        result,
        400,
        'INVALID_DATE_RANGE'
    );

    // TEST 16: Approved donation URL

    result = await request(
        'PUT',
        '/campaigns/' + id,
        { donation_info_url: APPROVED_URL }
    );

    assert.equal(
        result.body.data.campaign.donation_info_url,
        APPROVED_URL
    );

    check('Accept approved donation URL', result, 200);

    // TEST 17: Unapproved donation URL

    result = await request(
        'PUT',
        '/campaigns/' + id,
        { donation_info_url: UNAPPROVED_URL }
    );

    check(
        'Reject unapproved donation URL',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 18: Insecure donation URL

    result = await request(
        'PUT',
        '/campaigns/' + id,
        {
            donation_info_url:
                'http:' + '//example.invalid/donate'
        }
    );

    check(
        'Reject insecure donation URL',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 19: Remove donation URL

    result = await request(
        'PUT',
        '/campaigns/' + id,
        { donation_info_url: null }
    );

    assert.equal(
        result.body.data.campaign.donation_info_url,
        null
    );

    check('Remove donation URL', result, 200);

    // TEST 20: Activate campaign

    result = await request(
        'PATCH',
        '/campaigns/' + id + '/status',
        { status: 'ACTIVE' }
    );

    assert.equal(
        result.body.data.campaign.status,
        'ACTIVE'
    );

    check('Activate campaign', result, 200);

    // TEST 21: Repeated activation

    result = await request(
        'PATCH',
        '/campaigns/' + id + '/status',
        { status: 'ACTIVE' }
    );

    check('Repeated activation is safe', result, 200);

    // TEST 22: Invalid lifecycle transition

    result = await request(
        'PATCH',
        '/campaigns/' + id + '/status',
        { status: 'DRAFT' }
    );

    check(
        'Reject ACTIVE to DRAFT transition',
        result,
        409,
        'INVALID_STATUS_TRANSITION'
    );

    // TEST 23: Invalid active campaign dates

    result = await request(
        'PUT',
        '/campaigns/' + id,
        {
            start_date: dateOffset(2),
            end_date: dateOffset(10)
        }
    );

    check(
        'Reject future dates for active campaign',
        result,
        409,
        'INVALID_ACTIVE_CAMPAIGN_DATES'
    );

    // TEST 24: Complete campaign

    result = await request(
        'PATCH',
        '/campaigns/' + id + '/status',
        { status: 'COMPLETED' }
    );

    assert.equal(
        result.body.data.campaign.status,
        'COMPLETED'
    );

    check('Complete campaign', result, 200);

    // TEST 25: Completed campaign cannot reactivate

    result = await request(
        'PATCH',
        '/campaigns/' + id + '/status',
        { status: 'ACTIVE' }
    );

    check(
        'Reject completed campaign reactivation',
        result,
        409,
        'INVALID_STATUS_TRANSITION'
    );

    // TEST 26: Completed campaign cannot be edited

    result = await request(
        'PUT',
        '/campaigns/' + id,
        { title: 'Invalid Completed Update' }
    );

    check(
        'Reject completed campaign editing',
        result,
        409,
        'CAMPAIGN_NOT_EDITABLE'
    );

    // TEST 27: Create future campaign

    result = await createCampaign(
        campaignData('Future Campaign', 5, 15)
    );

    check('Create future campaign', result, 201);

    const futureId = result.body.data.campaign.campaign_id;

    // TEST 28: Reject premature activation

    result = await request(
        'PATCH',
        '/campaigns/' + futureId + '/status',
        { status: 'ACTIVE' }
    );

    check(
        'Reject future campaign activation',
        result,
        409,
        'CAMPAIGN_NOT_STARTED'
    );

    // TEST 29: Create expired campaign

    result = await createCampaign(
        campaignData('Expired Campaign', -15, -5)
    );

    check('Create expired campaign record', result, 201);

    const expiredId = result.body.data.campaign.campaign_id;

    // TEST 30: Reject expired activation

    result = await request(
        'PATCH',
        '/campaigns/' + expiredId + '/status',
        { status: 'ACTIVE' }
    );

    check(
        'Reject expired campaign activation',
        result,
        409,
        'CAMPAIGN_EXPIRED'
    );

    // TEST 31: Cancel campaign

    result = await request(
        'PATCH',
        '/campaigns/' + futureId + '/status',
        { status: 'CANCELLED' }
    );

    assert.equal(
        result.body.data.campaign.status,
        'CANCELLED'
    );

    check('Cancel campaign', result, 200);

    // TEST 32: Cancelled campaign cannot reactivate

    result = await request(
        'PATCH',
        '/campaigns/' + futureId + '/status',
        { status: 'ACTIVE' }
    );

    check(
        'Reject cancelled campaign reactivation',
        result,
        409,
        'INVALID_STATUS_TRANSITION'
    );

    // TEST 33: Unauthorized access

    result = await request(
        'GET',
        '/campaigns',
        undefined,
        false
    );

    check('Reject unauthorized campaign access', result, 401);

    // TEST 34: Invalid campaign ID

    result = await request(
        'GET',
        '/campaigns/invalid'
    );

    check(
        'Reject invalid campaign ID',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 35: Nonexistent campaign

    result = await request(
        'GET',
        '/campaigns/4294967295'
    );

    check(
        'Reject nonexistent campaign',
        result,
        404,
        'CAMPAIGN_NOT_FOUND'
    );

    // TEST 36: Invalid pagination

    result = await request(
        'GET',
        '/campaigns?limit=500'
    );

    check(
        'Reject invalid pagination limit',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 37: Direct status modification

    result = await request(
        'PUT',
        '/campaigns/' + expiredId,
        { status: 'ACTIVE' }
    );

    check(
        'Reject direct status modification',
        result,
        400,
        'VALIDATION_ERROR'
    );

    // TEST 38: Unapproved URL during creation

    result = await createCampaign({
        ...campaignData('Unapproved Donation Campaign'),
        donation_info_url: UNAPPROVED_URL
    });

    check(
        'Reject unapproved donation URL during creation',
        result,
        400,
        'VALIDATION_ERROR'
    );

}

async function main() {

    try {

        await runTests();

    } finally {

        await cleanup();

    }

    console.log('\n====================================');
    console.log('ALL ' + passed + ' CAMPAIGN TESTS PASSED');
    console.log('====================================');

}

main().catch(error => {

    console.error('\n[TEST FAILED]', error.message);

    process.exitCode = 1;

});