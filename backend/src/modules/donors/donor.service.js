const { pool } = require('../../config/database');

// ========================================
// DONOR RESPONSE FIELDS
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
// FORMAT DONOR TIMESTAMPS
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
            `INSERT INTO donors (
                full_name,
                mobile,
                email,
                category,
                consent_status,
                status,
                notes,
                created_by
            )
            VALUES (?, ?, ?, ?, 'PENDING', 'ACTIVE', ?, ?)`,
            [
                full_name,
                mobile,
                email,
                category,
                notes,
                adminId
            ]
        );

        return await getDonorById(result.insertId);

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

    if (search) {

        const escapedSearch = search.replace(
            /[!%_]/g,
            character => '!' + character
        );

        const searchValue = `%${escapedSearch}%`;

        conditions.push(
            `(full_name LIKE ? ESCAPE '!'
              OR mobile LIKE ? ESCAPE '!'
              OR email LIKE ? ESCAPE '!')`
        );

        parameters.push(
            searchValue,
            searchValue,
            searchValue
        );
    }

    if (category) {

        conditions.push('category = ?');
        parameters.push(category);
    }

    if (consent_status) {

        conditions.push('consent_status = ?');
        parameters.push(consent_status);
    }

    if (status) {

        conditions.push('status = ?');
        parameters.push(status);
    }

    const whereClause = conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (page - 1) * limit;

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM donors
         ${whereClause}`,
        parameters
    );

    const total = Number(countRows[0].total);

    const [rows] = await pool.execute(
        `SELECT ${DONOR_FIELDS}
         FROM donors
         ${whereClause}
         ORDER BY donor_id DESC
         LIMIT ? OFFSET ?`,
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
// GET INDIVIDUAL DONOR
// ========================================

async function getDonorById(donorId) {

    const [rows] = await pool.execute(
        `SELECT ${DONOR_FIELDS}
         FROM donors
         WHERE donor_id = ?
         LIMIT 1`,
        [donorId]
    );

    if (rows.length === 0) {

        return null;
    }

    return formatDonor(rows[0]);
}

// ========================================
// UPDATE DONOR
// ========================================

async function updateDonor(donorId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [existingRows] = await connection.execute(
            `SELECT ${DONOR_FIELDS}
             FROM donors
             WHERE donor_id = ?
             FOR UPDATE`,
            [donorId]
        );

        if (existingRows.length === 0) {

            await connection.rollback();

            return null;
        }

        const existingDonor = existingRows[0];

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

                updates.push(`${field} = ?`);
                parameters.push(data[field]);
            }
        }

        const mobileChanged =
            data.mobile !== undefined &&
            data.mobile !== existingDonor.mobile;

        if (
            mobileChanged &&
            existingDonor.consent_status === 'OPTED_OUT'
        ) {

            const error = new Error(
                'Cannot change the mobile number of an opted-out donor'
            );

            error.code = 'OPTED_OUT_MOBILE_CHANGE';

            throw error;
        }

        if (mobileChanged) {

            updates.push("consent_status = 'PENDING'");
            updates.push('consent_recorded_at = NULL');
            updates.push('consent_source = NULL');
            updates.push('opted_out_at = NULL');
        }

        if (updates.length === 0) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        parameters.push(donorId);

        await connection.execute(
            `UPDATE donors
             SET ${updates.join(', ')}
             WHERE donor_id = ?`,
            parameters
        );

        const [updatedRows] = await connection.execute(
            `SELECT ${DONOR_FIELDS}
             FROM donors
             WHERE donor_id = ?`,
            [donorId]
        );

        const updatedDonor = formatDonor(updatedRows[0]);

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
            `SELECT ${DONOR_FIELDS}
             FROM donors
             WHERE donor_id = ?
             FOR UPDATE`,
            [donorId]
        );

        if (rows.length === 0) {

            await connection.rollback();

            return null;
        }

        const existingDonor = rows[0];

        // Repeated requests should not change the record

        if (existingDonor.status === status) {

            await connection.commit();

            return formatDonor(existingDonor);
        }

        // Update status without modifying consent

        await connection.execute(
            `UPDATE donors
             SET status = ?
             WHERE donor_id = ?`,
            [
                status,
                donorId
            ]
        );

        const [updatedRows] = await connection.execute(
            `SELECT ${DONOR_FIELDS}
             FROM donors
             WHERE donor_id = ?`,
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
// EXPORT SERVICES
// ========================================

module.exports = {
    createDonor,
    getAllDonors,
    getDonorById,
    updateDonor,
    updateDonorStatus
};