const { pool } = require('../../config/database');

const {
    isApprovedDonationUrl
} = require('../../utils/donation-url');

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

const STATUS_TRANSITIONS = {
    DRAFT: ['ACTIVE', 'CANCELLED'],
    ACTIVE: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: []
};


// Create custom service error

function createError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}


// Format timestamps

function formatTimestamp(value) {
    if (!value) return null;

    if (value instanceof Date) {
        return value.toISOString();
    }

    return new Date(
        String(value).replace(' ', 'T') + 'Z'
    ).toISOString();
}


// Format dates

function formatDate(value) {
    if (!value) return null;

    if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);
}


// Format campaign response

function formatCampaign(campaign) {
    if (!campaign) return null;

    return {
        ...campaign,
        start_date: formatDate(campaign.start_date),
        end_date: formatDate(campaign.end_date),
        created_at: formatTimestamp(campaign.created_at),
        updated_at: formatTimestamp(campaign.updated_at)
    };
}


// Get current date in Indian Standard Time

function getCurrentDate() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}


// Escape SQL LIKE special characters

function escapeLike(value) {
    return value.replace(/[!%_]/g, char => `!${char}`);
}


// Validate approved donation URL

function validateDonationUrl(url) {
    if (!isApprovedDonationUrl(url)) {
        throw createError(
            'UNAPPROVED_DONATION_URL',
            'Campaign contains an unapproved donation URL'
        );
    }
}


// Create campaign

async function createCampaign(data, adminId) {

    if (data.end_date < data.start_date) {
        throw createError(
            'INVALID_DATE_RANGE',
            'End date cannot be earlier than start date'
        );
    }

    validateDonationUrl(data.donation_info_url);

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
            data.campaign_type || 'GENERAL_SUPPORT',
            data.start_date,
            data.end_date,
            data.donation_info_url ?? null,
            adminId
        ]
    );

    return getCampaignById(result.insertId);
}


// Get campaign by ID

async function getCampaignById(campaignId) {

    const [rows] = await pool.execute(
        `SELECT ${CAMPAIGN_FIELDS}
         FROM campaigns
         WHERE campaign_id = ?
         LIMIT 1`,
        [campaignId]
    );

    return rows.length
        ? formatCampaign(rows[0])
        : null;
}


// Get all campaigns with filters and pagination

async function getAllCampaigns(filters = {}) {

    const conditions = [];
    const params = [];

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const offset = (page - 1) * limit;

    if (filters.search) {

        const search = `%${escapeLike(filters.search)}%`;

        conditions.push(
            `(title LIKE ? ESCAPE '!'
              OR description LIKE ? ESCAPE '!')`
        );

        params.push(search, search);
    }

    if (filters.campaign_type) {
        conditions.push('campaign_type = ?');
        params.push(filters.campaign_type);
    }

    if (filters.status) {
        conditions.push('status = ?');
        params.push(filters.status);
    }

    if (filters.start_date) {
        conditions.push('end_date >= ?');
        params.push(filters.start_date);
    }

    if (filters.end_date) {
        conditions.push('start_date <= ?');
        params.push(filters.end_date);
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM campaigns
         ${whereClause}`,
        params
    );

    const total = Number(countRows[0].total);

    const [rows] = await pool.execute(
        `SELECT ${CAMPAIGN_FIELDS}
         FROM campaigns
         ${whereClause}
         ORDER BY campaign_id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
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


// Update campaign details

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

        const campaign = rows[0];

        if (
            campaign.status === 'COMPLETED' ||
            campaign.status === 'CANCELLED'
        ) {
            throw createError(
                'CAMPAIGN_NOT_EDITABLE',
                'Completed or cancelled campaigns cannot be edited'
            );
        }

        const startDate =
            data.start_date ??
            formatDate(campaign.start_date);

        const endDate =
            data.end_date ??
            formatDate(campaign.end_date);

        if (endDate < startDate) {
            throw createError(
                'INVALID_DATE_RANGE',
                'End date cannot be earlier than start date'
            );
        }

        if (campaign.status === 'ACTIVE') {

            const today = getCurrentDate();

            if (today < startDate || today > endDate) {
                throw createError(
                    'INVALID_ACTIVE_CAMPAIGN_DATES',
                    'Active campaign dates must include the current date'
                );
            }
        }

        // Validate new donation URL if supplied

        if (
            Object.prototype.hasOwnProperty.call(
                data,
                'donation_info_url'
            )
        ) {
            validateDonationUrl(data.donation_info_url);
        }

        // Ensure active campaigns retain approved links

        if (campaign.status === 'ACTIVE') {

            const effectiveUrl =
                Object.prototype.hasOwnProperty.call(
                    data,
                    'donation_info_url'
                )
                    ? data.donation_info_url
                    : campaign.donation_info_url;

            validateDonationUrl(effectiveUrl);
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
        const params = [];

        for (const field of allowedFields) {

            if (
                Object.prototype.hasOwnProperty.call(
                    data,
                    field
                ) &&
                data[field] !== undefined
            ) {
                updates.push(`${field} = ?`);
                params.push(data[field]);
            }
        }

        if (updates.length === 0) {
            throw createError(
                'EMPTY_UPDATE',
                'Provide at least one field to update'
            );
        }

        params.push(campaignId);

        await connection.execute(
            `UPDATE campaigns
             SET ${updates.join(', ')}
             WHERE campaign_id = ?`,
            params
        );

        const [updatedRows] = await connection.execute(
            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?`,
            [campaignId]
        );

        await connection.commit();

        return formatCampaign(updatedRows[0]);

    } catch (error) {

        await connection.rollback();
        throw error;

    } finally {

        connection.release();
    }
}


// Update campaign lifecycle status

async function updateCampaignStatus(campaignId, status) {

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

        const campaign = rows[0];

        const currentStatus = campaign.status;

        if (
            !Object.prototype.hasOwnProperty.call(
                STATUS_TRANSITIONS,
                status
            )
        ) {
            throw createError(
                'INVALID_CAMPAIGN_STATUS',
                'Invalid campaign status'
            );
        }

        // Security: verify donation URL before activation
        // Also check repeated ACTIVE requests

        if (status === 'ACTIVE') {
            validateDonationUrl(campaign.donation_info_url);
        }

        // Allow repeated requests for the same status

        if (currentStatus === status) {

            await connection.commit();

            return formatCampaign(campaign);
        }

        const allowedTransitions =
            STATUS_TRANSITIONS[currentStatus] || [];

        if (!allowedTransitions.includes(status)) {
            throw createError(
                'INVALID_STATUS_TRANSITION',
                `Cannot change campaign status from ${currentStatus} to ${status}`
            );
        }

        // Validate campaign dates before activation

        if (status === 'ACTIVE') {

            const today = getCurrentDate();

            const startDate =
                formatDate(campaign.start_date);

            const endDate =
                formatDate(campaign.end_date);

            if (today < startDate) {
                throw createError(
                    'CAMPAIGN_NOT_STARTED',
                    'Campaign cannot be activated before its start date'
                );
            }

            if (today > endDate) {
                throw createError(
                    'CAMPAIGN_EXPIRED',
                    'Expired campaign cannot be activated'
                );
            }
        }

        await connection.execute(
            `UPDATE campaigns
             SET status = ?
             WHERE campaign_id = ?`,
            [status, campaignId]
        );

        const [updatedRows] = await connection.execute(
            `SELECT ${CAMPAIGN_FIELDS}
             FROM campaigns
             WHERE campaign_id = ?`,
            [campaignId]
        );

        await connection.commit();

        return formatCampaign(updatedRows[0]);

    } catch (error) {

        await connection.rollback();
        throw error;

    } finally {

        connection.release();
    }
}


// Export campaign services

module.exports = {
    createCampaign,
    getCampaignById,
    getAllCampaigns,
    updateCampaign,
    updateCampaignStatus
};