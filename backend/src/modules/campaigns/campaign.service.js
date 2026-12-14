const { pool } = require('../../config/database');

// ========================================
// CAMPAIGN DATABASE FIELDS
// ========================================

const CAMPAIGN_FIELDS = `
    campaign_id,
    title,
    description,
    campaign_type,
    start_date,
    end_date,
    status,
    donation_info_url,
    created_by,
    created_at,
    updated_at
`;

// ========================================
// CAMPAIGN STATUS TRANSITIONS
// ========================================

const STATUS_TRANSITIONS = {
    DRAFT: ['ACTIVE', 'CANCELLED'],
    ACTIVE: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: []
};

// ========================================
// HELPER FUNCTIONS
// ========================================

function createError(code, message) {

    const error = new Error(message);

    error.code = code;

    return error;

}

function formatTimestamp(value) {

    if (!value) {
        return null;
    }

    if (value instanceof Date) {
        return value.toISOString();
    }

    return new Date(
        value.replace(' ', 'T') + 'Z'
    ).toISOString();

}

function formatDate(value) {

    if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);

}

function formatCampaign(campaign) {

    if (!campaign) {
        return null;
    }

    return {

        ...campaign,

        start_date: formatDate(campaign.start_date),

        end_date: formatDate(campaign.end_date),

        created_at: formatTimestamp(campaign.created_at),

        updated_at: formatTimestamp(campaign.updated_at)

    };

}

function getCurrentDate() {

    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());

}

function escapeLike(value) {

    return value.replace(/[!%_]/g, char => '!' + char);

}

// ========================================
// CREATE CAMPAIGN
// ========================================

async function createCampaign(data, adminId) {

    if (data.end_date < data.start_date) {

        throw createError(
            'INVALID_DATE_RANGE',
            'End date cannot be earlier than start date'
        );

    }

    const [result] = await pool.execute(

        `INSERT INTO campaigns (
            title,
            description,
            campaign_type,
            start_date,
            end_date,
            status,
            donation_info_url,
            created_by
        )
        VALUES (?, ?, ?, ?, ?, 'DRAFT', ?, ?)`,

        [
            data.title,
            data.description ?? null,
            data.campaign_type ?? 'GENERAL_SUPPORT',
            data.start_date,
            data.end_date,
            data.donation_info_url ?? null,
            adminId
        ]

    );

    return getCampaignById(result.insertId);

}

// ========================================
// GET CAMPAIGN BY ID
// ========================================

async function getCampaignById(campaignId) {

    const [rows] = await pool.execute(

        `SELECT ${CAMPAIGN_FIELDS}
         FROM campaigns
         WHERE campaign_id = ?
         LIMIT 1`,

        [campaignId]

    );

    return formatCampaign(rows[0]);

}

// ========================================
// GET ALL CAMPAIGNS
// ========================================

async function getAllCampaigns(filters = {}) {

    const conditions = [];
    const values = [];

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;

    const offset = (page - 1) * limit;

    // Search by title or description

    if (filters.search) {

        const searchValue =
            '%' + escapeLike(filters.search) + '%';

        conditions.push(
            `(title LIKE ? ESCAPE '!'
              OR description LIKE ? ESCAPE '!')`
        );

        values.push(searchValue, searchValue);

    }

    // Filter by campaign type

    if (filters.campaign_type) {

        conditions.push('campaign_type = ?');

        values.push(filters.campaign_type);

    }

    // Filter by campaign status

    if (filters.status) {

        conditions.push('status = ?');

        values.push(filters.status);

    }

    // Filter campaigns overlapping a date range

    if (filters.start_date) {

        conditions.push('end_date >= ?');

        values.push(filters.start_date);

    }

    if (filters.end_date) {

        conditions.push('start_date <= ?');

        values.push(filters.end_date);

    }

    const whereClause = conditions.length > 0
        ? 'WHERE ' + conditions.join(' AND ')
        : '';

    // Count matching campaigns

    const [countRows] = await pool.execute(

        `SELECT COUNT(*) AS total
         FROM campaigns
         ${whereClause}`,

        values

    );

    const total = Number(countRows[0].total);

    // Retrieve paginated campaigns

    const [rows] = await pool.execute(

        `SELECT ${CAMPAIGN_FIELDS}
         FROM campaigns
         ${whereClause}
         ORDER BY campaign_id DESC
         LIMIT ? OFFSET ?`,

        [...values, limit, offset]

    );

    return {

        items: rows.map(formatCampaign),

        pagination: {

            page,

            limit,

            total,

            total_pages: Math.ceil(total / limit)

        }

    };

}

// ========================================
// UPDATE CAMPAIGN DETAILS
// ========================================

async function updateCampaign(campaignId, data) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [rows] = await connection.execute(

            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?
             FOR UPDATE`,

            [campaignId]

        );

        if (rows.length === 0) {

            await connection.rollback();

            return null;

        }

        const existing = formatCampaign(rows[0]);

        // Prevent editing closed campaigns

        if (
            existing.status === 'COMPLETED' ||
            existing.status === 'CANCELLED'
        ) {

            throw createError(
                'CAMPAIGN_NOT_EDITABLE',
                'Completed or cancelled campaigns cannot be edited'
            );

        }

        // Validate dates against existing values

        const startDate =
            data.start_date ?? existing.start_date;

        const endDate =
            data.end_date ?? existing.end_date;

        if (endDate < startDate) {

            throw createError(
                'INVALID_DATE_RANGE',
                'End date cannot be earlier than start date'
            );

        }

        // Protect active campaign dates

        if (
            existing.status === 'ACTIVE' &&
            (
                startDate > getCurrentDate() ||
                endDate < getCurrentDate()
            )
        ) {

            throw createError(
                'INVALID_ACTIVE_CAMPAIGN_DATES',
                'Active campaign dates must include the current date'
            );

        }

        const allowedFields = [

            'title',
            'description',
            'campaign_type',
            'start_date',
            'end_date',
            'donation_info_url'

        ];

        const updates = [];
        const values = [];

        for (const field of allowedFields) {

            if (
                Object.prototype.hasOwnProperty.call(
                    data,
                    field
                ) &&
                data[field] !== undefined
            ) {

                updates.push(`${field} = ?`);

                values.push(data[field]);

            }

        }

        if (updates.length === 0) {

            throw createError(
                'EMPTY_UPDATE',
                'Provide at least one field to update'
            );

        }

        values.push(campaignId);

        await connection.execute(

            `UPDATE campaigns
             SET ${updates.join(', ')}
             WHERE campaign_id = ?`,

            values

        );

        const [updatedRows] = await connection.execute(

            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?`,

            [campaignId]

        );

        const updatedCampaign =
            formatCampaign(updatedRows[0]);

        await connection.commit();

        return updatedCampaign;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();

    }

}

// ========================================
// UPDATE CAMPAIGN STATUS
// ========================================

async function updateCampaignStatus(
    campaignId,
    newStatus
) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [rows] = await connection.execute(

            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?
             FOR UPDATE`,

            [campaignId]

        );

        if (rows.length === 0) {

            await connection.rollback();

            return null;

        }

        const campaign = formatCampaign(rows[0]);

        const currentStatus = campaign.status;

        // Reject unknown statuses

        if (
            !Object.prototype.hasOwnProperty.call(
                STATUS_TRANSITIONS,
                newStatus
            )
        ) {

            throw createError(
                'INVALID_CAMPAIGN_STATUS',
                'Invalid campaign status'
            );

        }

        // Repeated status requests are safe

        if (currentStatus === newStatus) {

            await connection.commit();

            return campaign;

        }

        // Validate status transition

        const allowedTransitions =
            STATUS_TRANSITIONS[currentStatus] || [];

        if (!allowedTransitions.includes(newStatus)) {

            throw createError(

                'INVALID_STATUS_TRANSITION',

                `Campaign cannot change from ${currentStatus} to ${newStatus}`

            );

        }

        // Activation date validation

        if (newStatus === 'ACTIVE') {

            const today = getCurrentDate();

            if (today < campaign.start_date) {

                throw createError(
                    'CAMPAIGN_NOT_STARTED',
                    'Campaign start date has not arrived'
                );

            }

            if (today > campaign.end_date) {

                throw createError(
                    'CAMPAIGN_EXPIRED',
                    'Expired campaigns cannot be activated'
                );

            }

        }

        await connection.execute(

            `UPDATE campaigns
             SET status = ?
             WHERE campaign_id = ?`,

            [newStatus, campaignId]

        );

        const [updatedRows] = await connection.execute(

            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?`,

            [campaignId]

        );

        const updatedCampaign =
            formatCampaign(updatedRows[0]);

        await connection.commit();

        return updatedCampaign;

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();

    }

}

// ========================================
// EXPORT CAMPAIGN SERVICE
// ========================================

module.exports = {

    createCampaign,
    getCampaignById,
    getAllCampaigns,
    updateCampaign,
    updateCampaignStatus

};