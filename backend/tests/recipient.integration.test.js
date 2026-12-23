const assert = require('node:assert/strict');

const { pool } = require('../src/config/database');

const {
    isEligibleRecipient,
    getEligibleRecipients,
    getRecipientSummary,
    canSendToRecipient
} = require('../src/modules/groups/recipient.service');

let passed = 0;

function pass(message) {

    passed++;

    console.log(`[PASS] ${message}`);
}

async function runTests() {

    console.log('\n========================================');
    console.log('DONORCONNECT RECIPIENT ELIGIBILITY TESTS');
    console.log('========================================\n');

    // TEST 1

    assert.equal(
        isEligibleRecipient({
            status: 'ACTIVE',
            consent_status: 'OPTED_IN'
        }),
        true
    );

    pass('Active opted-in donor is eligible');

    // TEST 2

    assert.equal(
        isEligibleRecipient({
            status: 'ACTIVE',
            consent_status: 'PENDING'
        }),
        false
    );

    pass('Pending donor is excluded');

    // TEST 3

    assert.equal(
        isEligibleRecipient({
            status: 'ACTIVE',
            consent_status: 'OPTED_OUT'
        }),
        false
    );

    pass('Opted-out donor is excluded');

    // TEST 4

    assert.equal(
        isEligibleRecipient({
            status: 'INACTIVE',
            consent_status: 'OPTED_IN'
        }),
        false
    );

    pass('Inactive opted-in donor is excluded');

    // TEST 5

    assert.equal(
        isEligibleRecipient(null),
        false
    );

    pass('Missing donor is excluded');

    // FIND SYNTHETIC TEST GROUP

    const [groups] = await pool.execute(
        `
        SELECT group_id, group_name
        FROM donor_groups
        WHERE group_name LIKE ?
        ORDER BY group_id DESC
        LIMIT 1
        `,
        ['Updated Festival Donors%']
    );

    assert.ok(
        groups.length > 0,
        'Synthetic test group was not found'
    );

    const groupId = groups[0].group_id;

    console.log(
        '\nTesting group:',
        groups[0].group_name
    );

    console.log('');

    // TEST 6

    const recipients = await getEligibleRecipients(
        groupId
    );

    assert.ok(
        Array.isArray(recipients)
    );

    pass('Eligible recipient list retrieved');

    // TEST 7

    assert.ok(
        recipients.every(
            donor => isEligibleRecipient(donor)
        )
    );

    pass('Recipient list contains only eligible donors');

    // TEST 8

    const summary = await getRecipientSummary(
        groupId
    );

    assert.equal(
        summary.total_members,
        summary.eligible_members
        + summary.ineligible_members
    );

    pass('Recipient summary totals are correct');

    // TEST 9

    assert.equal(
        summary.ineligible_members,
        summary.pending_members
        + summary.opted_out_members
        + summary.inactive_members
    );

    pass('Ineligible recipient categories are correct');

    // TEST 10

    assert.equal(
        recipients.length,
        summary.eligible_members
    );

    pass('Eligible count matches recipient list');

    // TEST 11

    const [members] = await pool.execute(
        `
        SELECT
            d.donor_id,
            d.status,
            d.consent_status

        FROM donor_group_members gm

        INNER JOIN donors d
            ON gm.donor_id = d.donor_id

        WHERE gm.group_id = ?
        `,
        [groupId]
    );

    assert.ok(
        members.length > 0,
        'Test group must contain donors'
    );

    const expectedIds = members
        .filter(isEligibleRecipient)
        .map(donor => donor.donor_id)
        .sort((a, b) => a - b);

    const actualIds = recipients
        .map(donor => donor.donor_id)
        .sort((a, b) => a - b);

    assert.deepEqual(
        actualIds,
        expectedIds
    );

    pass('Correct donors selected from database');

    // TEST 12

    for (const member of members) {

        const result = await canSendToRecipient(
            groupId,
            member.donor_id
        );

        assert.equal(
            result.eligible,
            isEligibleRecipient(member)
        );
    }

    pass('Individual recipient rechecks are correct');

    // TEST 13

    const missingRecipient = await canSendToRecipient(
        groupId,
        4294967295
    );

    assert.equal(
        missingRecipient.eligible,
        false
    );

    assert.equal(
        missingRecipient.reason,
        'NOT_GROUP_MEMBER'
    );

    pass('Non-member cannot receive group messages');

    // TEST 14

    await assert.rejects(
        () => getEligibleRecipients(4294967295),
        { code: 'GROUP_NOT_FOUND' }
    );

    pass('Nonexistent group rejected');

    // TEST 15

    await assert.rejects(
        () => getEligibleRecipients(-1),
        { code: 'VALIDATION_ERROR' }
    );

    pass('Invalid group ID rejected');

    // FINAL SUMMARY

    console.log('\n========================================');
    console.log('RECIPIENT SUMMARY');
    console.log('========================================');

    console.table([summary]);

    console.log('\n========================================');
    console.log(`ALL ${passed} RECIPIENT TESTS PASSED`);
    console.log('========================================\n');
}

runTests()
    .catch(error => {

        console.error(
            '\n[FAIL]',
            error.message
        );

        process.exitCode = 1;
    })
    .finally(async () => {

        await pool.end();
    });