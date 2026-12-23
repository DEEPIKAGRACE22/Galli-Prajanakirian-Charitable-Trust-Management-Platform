const { pool } = require('../../config/database');

// ========================================
// DONOR SELECT FIELDS
// ========================================

const DONOR_FIELDS = `
    donor_id,
    full_name,
    mobile,
    email,
    category,
    consent_status,
    consent_recorded_at,
    consent_source,
    opted_out_at,
    status,
    notes,
    created_by,
    created_at,
    updated_at
`;

// ========================================
// FORMAT DONOR DATA
// ========================================

function formatDonor(donor) {

    const result = { ...donor };

    const dateFields = [
        'created_at',
        'updated_at',
        'consent_recorded_at',
        'opted_out_at'
    ];

    for (const field of dateFields) {

        if (result[field]) {

            const value = result[field];

            result[field] = value instanceof Date
                ? value.toISOString()
                : new Date(
                    value.replace(' ', 'T') + 'Z'
                ).toISOString();
        }
    }

    return result;
}

// ========================================
// DUPLICATE MOBILE ERROR
// ========================================

function duplicateMobileError() {

    const error = new Error(
        'A donor with this mobile number already exists'
    );

    error.code = 'DUPLICATE_MOBILE';

    return error;
}

// ========================================
// CREATE DONOR
// ========================================

async function createDonor(data, adminId) {

    const {
        full_name,
        mobile,
        email = null,
        category = 'GENERAL',
        notes = null
    } = data;

    try {

        const [result] = await pool.execute(
            `
            INSERT INTO donors (
                full_name,
                mobile,
                email,
                category,
                consent_status,
                status,
                notes,
                created_by
            )
            VALUES (
                ?, ?, ?, ?,
                'PENDING',
                'ACTIVE',
                ?, ?
            )
            `,
            [
                full_name,
                mobile,
                email,
                category,
                notes,
                adminId
            ]
        );

        return await getDonorById(
            result.insertId
        );

    } catch (error) {

        if (error.code === 'ER_DUP_ENTRY') {
            throw duplicateMobileError();
        }

        throw error;
    }
}

// ========================================
// GET ALL DONORS
// ========================================

async function getAllDonors(filters) {

    const {
        search,
        category,
        consent_status,
        status,
        page = 1,
        limit = 20
    } = filters;

    const conditions = [];

    const parameters = [];

    // Search by name, mobile or email

    if (search) {

        const escapedSearch = search.replace(
            /[!%_]/g,
            character => '!' + character
        );

        const searchValue = `%${escapedSearch}%`;

        conditions.push(`
            (
                full_name LIKE ? ESCAPE '!'
                OR mobile LIKE ? ESCAPE '!'
                OR email LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            searchValue,
            searchValue,
            searchValue
        );
    }

    // Filter by category

    if (category) {

        conditions.push(
            'category = ?'
        );

        parameters.push(category);
    }

    // Filter by consent status

    if (consent_status) {

        conditions.push(
            'consent_status = ?'
        );

        parameters.push(consent_status);
    }

    // Filter by donor status

    if (status) {

        conditions.push(
            'status = ?'
        );

        parameters.push(status);
    }

    const whereClause = conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (page - 1) * limit;

    // Count matching donors

    const [countRows] = await pool.execute(
        `
        SELECT COUNT(*) AS total
        FROM donors
        ${whereClause}
        `,
        parameters
    );

    const total = Number(
        countRows[0].total
    );

    // Retrieve matching donors

    const [rows] = await pool.execute(
        `
        SELECT ${DONOR_FIELDS}
        FROM donors
        ${whereClause}
        ORDER BY donor_id DESC
        LIMIT ? OFFSET ?
        `,
        [
            ...parameters,
            limit,
            offset
        ]
    );

    return {

        items: rows.map(formatDonor),

        pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit)
        }
    };
}

// ========================================
// GET DONOR BY ID
// ========================================

async function getDonorById(donorId) {

    const [rows] = await pool.execute(
        `
        SELECT ${DONOR_FIELDS}
        FROM donors
        WHERE donor_id = ?
        LIMIT 1
        `,
        [donorId]
    );

    if (rows.length === 0) {
        return null;
    }

    return formatDonor(rows[0]);
}

// ========================================
// UPDATE DONOR DETAILS
// ========================================

async function updateDonor(donorId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Retrieve and lock the donor record

        const [existingRows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            FOR UPDATE
            `,
            [donorId]
        );

        if (existingRows.length === 0) {

            await connection.rollback();

            return null;
        }

        const existingDonor = existingRows[0];

        // Only these fields can be updated directly

        const allowedFields = [
            'full_name',
            'mobile',
            'email',
            'category',
            'notes'
        ];

        const updates = [];

        const parameters = [];

        for (const field of allowedFields) {

            if (data[field] !== undefined) {

                updates.push(
                    `${field} = ?`
                );

                parameters.push(
                    data[field]
                );
            }
        }

        // Detect mobile number changes

        const mobileChanged =
            data.mobile !== undefined
            && data.mobile !== existingDonor.mobile;

        // Protect opted-out donors

        if (
            mobileChanged
            && existingDonor.consent_status === 'OPTED_OUT'
        ) {

            const error = new Error(
                'Cannot change the mobile number of an opted-out donor'
            );

            error.code = 'OPTED_OUT_MOBILE_CHANGE';

            throw error;
        }

        // Consent does not transfer to a new number

        if (mobileChanged) {

            updates.push(
                "consent_status = 'PENDING'"
            );

            updates.push(
                'consent_recorded_at = NULL'
            );

            updates.push(
                'consent_source = NULL'
            );

            updates.push(
                'opted_out_at = NULL'
            );
        }

        // Handle requests without changes

        if (updates.length === 0) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        parameters.push(donorId);

        // Update donor details

        await connection.execute(
            `
            UPDATE donors
            SET ${updates.join(', ')}
            WHERE donor_id = ?
            `,
            parameters
        );

        // Retrieve updated donor

        const [updatedRows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            `,
            [donorId]
        );

        const updatedDonor = formatDonor(
            updatedRows[0]
        );

        await connection.commit();

        return updatedDonor;

    } catch (error) {

        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {

            throw duplicateMobileError();
        }

        throw error;

    } finally {

        connection.release();
    }
}

// ========================================
// UPDATE DONOR STATUS
// ========================================

async function updateDonorStatus(donorId, status) {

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

        // Avoid unnecessary updates

        if (existingDonor.status === status) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        // Update only the donor status
        // WhatsApp consent remains unchanged

        await connection.execute(
            `
            UPDATE donors
            SET status = ?
            WHERE donor_id = ?
            `,
            [
                status,
                donorId
            ]
        );

        const [updatedRows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            `,
            [donorId]
        );

        const donor = formatDonor(
            updatedRows[0]
        );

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
// UPDATE DONOR WHATSAPP CONSENT
// ========================================

async function updateDonorConsent(donorId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        // Retrieve and lock donor record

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
            consent_source,
            reconfirm_consent
        } = data;

        // ========================================
        // VALIDATE CONSENT STATUS
        // ========================================

        if (
            consent_status !== 'OPTED_IN'
            && consent_status !== 'OPTED_OUT'
        ) {

            const error = new Error(
                'Invalid consent status'
            );

            error.code = 'INVALID_CONSENT_STATUS';

            throw error;
        }

        // ========================================
        // VALIDATE CONSENT EVIDENCE
        // ========================================

        if (
            consent_status === 'OPTED_IN'
            && (
                typeof consent_source !== 'string'
                || consent_source.trim().length < 5
                || consent_source.trim().length > 150
            )
        ) {

            const error = new Error(
                'Valid consent evidence is required'
            );

            error.code = 'CONSENT_REQUIRED';

            throw error;
        }

        // ========================================
        // PRESERVE EXISTING CONSENT TIMESTAMPS
        // ========================================

        if (
            existingDonor.consent_status === consent_status
        ) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        // ========================================
        // PROTECT PREVIOUSLY OPTED-OUT DONORS
        // ========================================

        if (
            existingDonor.consent_status === 'OPTED_OUT'
            && consent_status === 'OPTED_IN'
        ) {

            // Require explicit reconfirmation

            if (reconfirm_consent !== true) {

                const error = new Error(
                    'Fresh explicit consent must be reconfirmed'
                );

                error.code = 'RECONSENT_REQUIRED';

                throw error;
            }

            // Prevent reuse of previous consent source

            if (
                existingDonor.consent_source
                && consent_source.trim().toLowerCase()
                === existingDonor.consent_source
                    .trim()
                    .toLowerCase()
            ) {

                const error = new Error(
                    'Provide new consent evidence instead of reusing the previous source'
                );

                error.code = 'FRESH_CONSENT_REQUIRED';

                throw error;
            }
        }

        // ========================================
        // RECORD OPT-IN
        // ========================================

        if (consent_status === 'OPTED_IN') {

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

        } else {

            // ========================================
            // RECORD OPT-OUT
            // ========================================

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
        }

        // Retrieve updated donor

        const [updatedRows] = await connection.execute(
            `
            SELECT ${DONOR_FIELDS}
            FROM donors
            WHERE donor_id = ?
            `,
            [donorId]
        );

        const donor = formatDonor(
            updatedRows[0]
        );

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
    createDonor,
    getAllDonors,
    getDonorById,
    updateDonor,
    updateDonorStatus,
    updateDonorConsent
};