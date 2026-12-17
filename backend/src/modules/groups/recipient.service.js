const { pool } = require('../../config/database');

// ========================================
// VALIDATE IDENTIFIER
// ========================================

function validateId(id) {

    if (
        !Number.isInteger(id)
        || id <= 0
        || id > 4294967295
    ) {

        const error = new Error(
            'Invalid identifier'
        );

        error.code = 'VALIDATION_ERROR';

        throw error;
    }
}

// ========================================
// CHECK INDIVIDUAL DONOR ELIGIBILITY
// ========================================

function isEligibleRecipient(donor) {

    if (!donor) {
        return false;
    }

    return (
        donor.status === 'ACTIVE'
        && donor.consent_status === 'OPTED_IN'
    );
}

// ========================================
// GET ALL ELIGIBLE GROUP RECIPIENTS
// ========================================

async function getEligibleRecipients(groupId) {

    validateId(groupId);

    const [groups] = await pool.execute(
        `
        SELECT
            group_id,
            group_name
        FROM donor_groups
        WHERE group_id = ?
        `,
        [groupId]
    );

    if (groups.length === 0) {

        const error = new Error(
            'Donor group not found'
        );

        error.code = 'GROUP_NOT_FOUND';

        throw error;
    }

    const [rows] = await pool.execute(
        `
        SELECT
            d.donor_id,
            d.full_name,
            d.mobile,
            d.category,
            d.consent_status,
            d.status

        FROM donor_group_members gm

        INNER JOIN donors d
            ON gm.donor_id = d.donor_id

        WHERE gm.group_id = ?

        AND d.status = 'ACTIVE'

        AND d.consent_status = 'OPTED_IN'

        ORDER BY d.donor_id ASC
        `,
        [groupId]
    );

    return rows;
}

// ========================================
// GET GROUP RECIPIENT SUMMARY
// ========================================

async function getRecipientSummary(groupId) {

    validateId(groupId);

    const [rows] = await pool.execute(
        `
        SELECT

            g.group_id,

            g.group_name,

            COUNT(d.donor_id) AS total_members,

            SUM(
                CASE
                    WHEN d.status = 'ACTIVE'
                    AND d.consent_status = 'OPTED_IN'
                    THEN 1
                    ELSE 0
                END
            ) AS eligible_members,

            SUM(
                CASE
                    WHEN d.status = 'ACTIVE'
                    AND d.consent_status = 'PENDING'
                    THEN 1
                    ELSE 0
                END
            ) AS pending_members,

            SUM(
                CASE
                    WHEN d.status = 'ACTIVE'
                    AND d.consent_status = 'OPTED_OUT'
                    THEN 1
                    ELSE 0
                END
            ) AS opted_out_members,

            SUM(
                CASE
                    WHEN d.status = 'INACTIVE'
                    THEN 1
                    ELSE 0
                END
            ) AS inactive_members

        FROM donor_groups g

        LEFT JOIN donor_group_members gm
            ON g.group_id = gm.group_id

        LEFT JOIN donors d
            ON gm.donor_id = d.donor_id

        WHERE g.group_id = ?

        GROUP BY
            g.group_id,
            g.group_name
        `,
        [groupId]
    );

    if (rows.length === 0) {

        const error = new Error(
            'Donor group not found'
        );

        error.code = 'GROUP_NOT_FOUND';

        throw error;
    }

    const summary = rows[0];

    const totalMembers = Number(
        summary.total_members
    );

    const eligibleMembers = Number(
        summary.eligible_members
    );

    return {

        group_id: summary.group_id,

        group_name: summary.group_name,

        total_members: totalMembers,

        eligible_members: eligibleMembers,

        ineligible_members:
            totalMembers - eligibleMembers,

        pending_members: Number(
            summary.pending_members
        ),

        opted_out_members: Number(
            summary.opted_out_members
        ),

        inactive_members: Number(
            summary.inactive_members
        )
    };
}

// ========================================
// RECHECK RECIPIENT BEFORE SENDING
// ========================================

async function canSendToRecipient(groupId, donorId) {

    validateId(groupId);

    validateId(donorId);

    const [rows] = await pool.execute(
        `
        SELECT
            d.donor_id,
            d.full_name,
            d.mobile,
            d.status,
            d.consent_status

        FROM donor_group_members gm

        INNER JOIN donors d
            ON gm.donor_id = d.donor_id

        WHERE gm.group_id = ?

        AND d.donor_id = ?

        LIMIT 1
        `,
        [
            groupId,
            donorId
        ]
    );

    if (rows.length === 0) {

        return {
            eligible: false,
            reason: 'NOT_GROUP_MEMBER'
        };
    }

    const donor = rows[0];

    if (donor.status !== 'ACTIVE') {

        return {
            eligible: false,
            reason: 'DONOR_INACTIVE'
        };
    }

    if (donor.consent_status === 'OPTED_OUT') {

        return {
            eligible: false,
            reason: 'DONOR_OPTED_OUT'
        };
    }

    if (donor.consent_status !== 'OPTED_IN') {

        return {
            eligible: false,
            reason: 'CONSENT_NOT_GRANTED'
        };
    }

    return {

        eligible: true,

        reason: null,

        donor: {
            donor_id: donor.donor_id,
            full_name: donor.full_name,
            mobile: donor.mobile
        }
    };
}

// ========================================
// EXPORT RECIPIENT SERVICES
// ========================================

module.exports = {
    isEligibleRecipient,
    getEligibleRecipients,
    getRecipientSummary,
    canSendToRecipient
};