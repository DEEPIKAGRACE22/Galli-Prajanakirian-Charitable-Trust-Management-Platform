const { pool } = require('../../config/database');

// ========================================
// GROUP SELECT QUERY
// ========================================

const GROUP_SELECT = `
    SELECT
        g.group_id,
        g.group_name,
        g.description,
        g.created_at,

        COUNT(d.donor_id) AS member_count,

        SUM(
            CASE
                WHEN d.status = 'ACTIVE'
                AND d.consent_status = 'OPTED_IN'
                THEN 1
                ELSE 0
            END
        ) AS eligible_member_count

    FROM donor_groups g

    LEFT JOIN donor_group_members gm
        ON g.group_id = gm.group_id

    LEFT JOIN donors d
        ON gm.donor_id = d.donor_id
`;

const GROUP_BY = `
    GROUP BY
        g.group_id,
        g.group_name,
        g.description,
        g.created_at
`;

// ========================================
// DATE FORMATTING
// ========================================

function formatDate(value) {

    if (!value) {
        return null;
    }

    return value instanceof Date
        ? value.toISOString()
        : new Date(
            value.replace(' ', 'T') + 'Z'
        ).toISOString();
}

// ========================================
// FORMAT GROUP
// ========================================

function formatGroup(group) {

    return {
        ...group,

        created_at: formatDate(
            group.created_at
        ),

        member_count: Number(
            group.member_count || 0
        ),

        eligible_member_count: Number(
            group.eligible_member_count || 0
        )
    };
}

// ========================================
// DUPLICATE GROUP ERROR
// ========================================

function duplicateGroupError() {

    const error = new Error(
        'A donor group with this name already exists'
    );

    error.code = 'DUPLICATE_GROUP';

    return error;
}

// ========================================
// CREATE GROUP
// ========================================

async function createGroup(data) {

    const {
        group_name,
        description = null
    } = data;

    try {

        const [result] = await pool.execute(
            `
            INSERT INTO donor_groups (
                group_name,
                description
            )
            VALUES (?, ?)
            `,
            [
                group_name,
                description
            ]
        );

        return await getGroupById(result.insertId);

    } catch (error) {

        if (error.code === 'ER_DUP_ENTRY') {
            throw duplicateGroupError();
        }

        throw error;
    }
}

// ========================================
// GET ALL GROUPS
// ========================================

async function getAllGroups(filters) {

    const {
        search,
        page = 1,
        limit = 20
    } = filters;

    const conditions = [];
    const parameters = [];

    if (search) {

        const escapedSearch = search.replace(
            /[!%_]/g,
            character => '!' + character
        );

        const searchValue = `%${escapedSearch}%`;

        conditions.push(`
            (
                g.group_name LIKE ? ESCAPE '!'
                OR g.description LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            searchValue,
            searchValue
        );
    }

    const whereClause = conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (page - 1) * limit;

    const [countRows] = await pool.execute(
        `
        SELECT COUNT(*) AS total
        FROM donor_groups g
        ${whereClause}
        `,
        parameters
    );

    const total = Number(countRows[0].total);

    const [rows] = await pool.execute(
        `
        ${GROUP_SELECT}
        ${whereClause}
        ${GROUP_BY}
        ORDER BY g.group_id DESC
        LIMIT ? OFFSET ?
        `,
        [
            ...parameters,
            limit,
            offset
        ]
    );

    return {
        items: rows.map(formatGroup),

        pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit)
        }
    };
}

// ========================================
// GET GROUP BY ID
// ========================================

async function getGroupById(groupId) {

    const [rows] = await pool.execute(
        `
        ${GROUP_SELECT}
        WHERE g.group_id = ?
        ${GROUP_BY}
        `,
        [groupId]
    );

    if (rows.length === 0) {
        return null;
    }

    return formatGroup(rows[0]);
}

// ========================================
// UPDATE GROUP
// ========================================

async function updateGroup(groupId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [existingRows] = await connection.execute(
            `
            SELECT group_id
            FROM donor_groups
            WHERE group_id = ?
            FOR UPDATE
            `,
            [groupId]
        );

        if (existingRows.length === 0) {

            await connection.rollback();

            return null;
        }

        const allowedFields = [
            'group_name',
            'description'
        ];

        const updates = [];
        const parameters = [];

        for (const field of allowedFields) {

            if (data[field] !== undefined) {

                updates.push(`${field} = ?`);

                parameters.push(data[field]);
            }
        }

        if (updates.length > 0) {

            parameters.push(groupId);

            await connection.execute(
                `
                UPDATE donor_groups
                SET ${updates.join(', ')}
                WHERE group_id = ?
                `,
                parameters
            );
        }

        const [rows] = await connection.execute(
            `
            ${GROUP_SELECT}
            WHERE g.group_id = ?
            ${GROUP_BY}
            `,
            [groupId]
        );

        const group = formatGroup(rows[0]);

        await connection.commit();

        return group;

    } catch (error) {

        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            throw duplicateGroupError();
        }

        throw error;

    } finally {

        connection.release();
    }
}

// ========================================
// ADD DONORS TO GROUP
// ========================================

async function addGroupMembers(groupId, donorIds) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Verify that the group exists

        const [groups] = await connection.execute(
            `
            SELECT group_id
            FROM donor_groups
            WHERE group_id = ?
            FOR UPDATE
            `,
            [groupId]
        );

        if (groups.length === 0) {

            await connection.rollback();

            return null;
        }

        const placeholders = donorIds
            .map(() => '?')
            .join(', ');

        // Verify that every donor exists

        const [donors] = await connection.execute(
            `
            SELECT donor_id
            FROM donors
            WHERE donor_id IN (${placeholders})
            ORDER BY donor_id
            FOR UPDATE
            `,
            donorIds
        );

        const existingDonorIds = new Set(
            donors.map(donor => donor.donor_id)
        );

        const missingDonorIds = donorIds.filter(
            id => !existingDonorIds.has(id)
        );

        if (missingDonorIds.length > 0) {

            const error = new Error(
                'One or more selected donors do not exist'
            );

            error.code = 'DONOR_NOT_FOUND';

            error.missingDonorIds = missingDonorIds;

            throw error;
        }

        // Identify existing group members

        const [members] = await connection.execute(
            `
            SELECT donor_id
            FROM donor_group_members
            WHERE group_id = ?
            AND donor_id IN (${placeholders})
            FOR UPDATE
            `,
            [
                groupId,
                ...donorIds
            ]
        );

        const existingMemberIds = new Set(
            members.map(member => member.donor_id)
        );

        const newDonorIds = donorIds.filter(
            id => !existingMemberIds.has(id)
        );

        // Insert only new memberships

        if (newDonorIds.length > 0) {

            const values = newDonorIds
                .map(() => '(?, ?)')
                .join(', ');

            const parameters = newDonorIds.flatMap(
                donorId => [groupId, donorId]
            );

            await connection.execute(
                `
                INSERT INTO donor_group_members (
                    group_id,
                    donor_id
                )
                VALUES ${values}
                `,
                parameters
            );
        }

        // Retrieve updated group information

        const [groupRows] = await connection.execute(
            `
            ${GROUP_SELECT}
            WHERE g.group_id = ?
            ${GROUP_BY}
            `,
            [groupId]
        );

        const result = {

            group: formatGroup(groupRows[0]),

            requested_count: donorIds.length,

            added_count: newDonorIds.length,

            already_member_count:
                donorIds.length - newDonorIds.length,

            added_donor_ids: newDonorIds
        };

        await connection.commit();

        return result;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}

// ========================================
// GET GROUP MEMBERS
// ========================================

async function getGroupMembers(groupId, filters) {

    const group = await getGroupById(groupId);

    if (!group) {
        return null;
    }

    const {
        search,
        consent_status,
        status,
        page = 1,
        limit = 20
    } = filters;

    const conditions = [
        'gm.group_id = ?'
    ];

    const parameters = [
        groupId
    ];

    if (search) {

        const escapedSearch = search.replace(
            /[!%_]/g,
            character => '!' + character
        );

        const searchValue = `%${escapedSearch}%`;

        conditions.push(`
            (
                d.full_name LIKE ? ESCAPE '!'
                OR d.mobile LIKE ? ESCAPE '!'
                OR d.email LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            searchValue,
            searchValue,
            searchValue
        );
    }

    if (consent_status) {

        conditions.push(
            'd.consent_status = ?'
        );

        parameters.push(consent_status);
    }

    if (status) {

        conditions.push(
            'd.status = ?'
        );

        parameters.push(status);
    }

    const whereClause = `
        WHERE ${conditions.join(' AND ')}
    `;

    const offset = (page - 1) * limit;

    const [countRows] = await pool.execute(
        `
        SELECT COUNT(*) AS total

        FROM donor_group_members gm

        INNER JOIN donors d
            ON gm.donor_id = d.donor_id

        ${whereClause}
        `,
        parameters
    );

    const total = Number(countRows[0].total);

    const [rows] = await pool.execute(
        `
        SELECT
            d.donor_id,
            d.full_name,
            d.mobile,
            d.email,
            d.category,
            d.consent_status,
            d.status,
            gm.added_at

        FROM donor_group_members gm

        INNER JOIN donors d
            ON gm.donor_id = d.donor_id

        ${whereClause}

        ORDER BY d.donor_id DESC

        LIMIT ? OFFSET ?
        `,
        [
            ...parameters,
            limit,
            offset
        ]
    );

    const items = rows.map(member => ({

        ...member,

        added_at: formatDate(
            member.added_at
        ),

        eligible_for_whatsapp:
            member.status === 'ACTIVE'
            && member.consent_status === 'OPTED_IN'
    }));

    return {

        group,

        items,

        pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit)
        }
    };
}

// ========================================
// REMOVE DONOR FROM GROUP
// ========================================

async function removeGroupMember(groupId, donorId) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Verify that the group exists

        const [groups] = await connection.execute(
            `
            SELECT group_id
            FROM donor_groups
            WHERE group_id = ?
            FOR UPDATE
            `,
            [groupId]
        );

        if (groups.length === 0) {

            await connection.rollback();

            return null;
        }

        // Verify that the donor exists

        const [donors] = await connection.execute(
            `
            SELECT donor_id
            FROM donors
            WHERE donor_id = ?
            FOR UPDATE
            `,
            [donorId]
        );

        if (donors.length === 0) {

            const error = new Error(
                'Donor not found'
            );

            error.code = 'DONOR_NOT_FOUND';

            throw error;
        }

        // Remove only the group membership

        const [result] = await connection.execute(
            `
            DELETE FROM donor_group_members
            WHERE group_id = ?
            AND donor_id = ?
            `,
            [
                groupId,
                donorId
            ]
        );

        // Retrieve updated group information

        const [groupRows] = await connection.execute(
            `
            ${GROUP_SELECT}
            WHERE g.group_id = ?
            ${GROUP_BY}
            `,
            [groupId]
        );

        const response = {

            group: formatGroup(groupRows[0]),

            donor_id: donorId,

            removed: result.affectedRows > 0
        };

        await connection.commit();

        return response;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}

// ========================================
// EXPORT SERVICES
// ========================================

// ========================================
// UPDATE DONOR CONSENT
// ========================================

async function updateDonorConsent(donorId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            FOR UPDATE
            `,
            [donorId]
        );

        if (rows.length === 0) {

            await connection.rollback();

            return null;
        }

        const existingDonor = rows[0];

        const {
            consent_status,
            consent_source
        } = data;

        // Repeated requests should not overwrite timestamps

        if (
            existingDonor.consent_status === consent_status
        ) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        // Record explicit opt-in

        if (consent_status === 'OPTED_IN') {

            if (
                typeof consent_source !== 'string'
                || consent_source.trim().length < 5
            ) {

                const error = new Error(
                    'Consent evidence is required for opt-in'
                );

                error.code = 'CONSENT_REQUIRED';

                throw error;
            }

            await connection.execute(
                `
                UPDATE donors
                SET
                    consent_status = 'OPTED_IN',
                    consent_recorded_at = UTC_TIMESTAMP(),
                    consent_source = ?,
                    opted_out_at = NULL
                WHERE donor_id = ?
                `,
                [
                    consent_source.trim(),
                    donorId
                ]
            );

        } else if (consent_status === 'OPTED_OUT') {

            // Record withdrawal of consent

            await connection.execute(
                `
                UPDATE donors
                SET
                    consent_status = 'OPTED_OUT',
                    opted_out_at = UTC_TIMESTAMP()
                WHERE donor_id = ?
                `,
                [donorId]
            );

        } else {

            const error = new Error(
                'Invalid consent status'
            );

            error.code = 'INVALID_CONSENT_STATUS';

            throw error;
        }

        const [updatedRows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            `,
            [donorId]
        );

        const donor = formatDonor(updatedRows[0]);

        await connection.commit();

        return donor;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}

// ========================================
// EXPORT DONOR SERVICES
// ========================================

module.exports = {
    createGroup,
    getAllGroups,
    getGroupById,
    updateGroup,
    addGroupMembers,
    getGroupMembers,
    removeGroupMember
};