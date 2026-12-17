
const { pool } = require('../../config/database');

// ========================================
// FORMAT COMMUNICATION DATES
// ========================================

function formatDate(value) {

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

// ========================================
// FORMAT COMMUNICATION DATA
// ========================================

function formatCommunication(communication) {

    const result = { ...communication };

    const dateFields = [
        'sent_at',
        'delivered_at',
        'read_at',
        'created_at',
        'updated_at',
        'scheduled_at'
    ];

    for (const field of dateFields) {

        if (result[field]) {
            result[field] = formatDate(result[field]);
        }

    }

    return result;
}

// ========================================
// GET ALL COMMUNICATIONS
// ========================================

async function getAllCommunications(filters) {

    const {
        campaign_id,
        donor_id,
        status,
        start_date,
        end_date,
        page = 1,
        limit = 20
    } = filters;

    // Build dynamic SQL conditions

    const conditions = [];

    const parameters = [];

    // Filter by campaign

    if (campaign_id !== undefined) {

        conditions.push(
            'cl.campaign_id = ?'
        );

        parameters.push(campaign_id);

    }

    // Filter by donor

    if (donor_id !== undefined) {

        conditions.push(
            'cl.donor_id = ?'
        );

        parameters.push(donor_id);

    }

    // Filter by communication status

    if (status) {

        conditions.push(
            'cl.status = ?'
        );

        parameters.push(status);

    }

    // Filter by start date

    if (start_date) {

        conditions.push(
            'cl.created_at >= ?'
        );

        parameters.push(
            `${start_date} 00:00:00`
        );

    }

    // Filter by end date (inclusive)

    if (end_date) {

        conditions.push(
            'cl.created_at < DATE_ADD(?, INTERVAL 1 DAY)'
        );

        parameters.push(
            `${end_date} 00:00:00`
        );

    }

    // Construct WHERE clause

    const whereClause = conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    // Calculate pagination offset

    const offset = (page - 1) * limit;

    // ========================================
    // COUNT MATCHING COMMUNICATIONS
    // ========================================

    const [countRows] = await pool.execute(
        `
            SELECT COUNT(*) AS total
            FROM communication_logs cl
            ${whereClause}
        `,
        parameters
    );

    const total = Number(
        countRows[0].total
    );

    // ========================================
    // RETRIEVE COMMUNICATION RECORDS
    // ========================================

    const [rows] = await pool.execute(
        `
            SELECT

                cl.log_id,
                cl.campaign_id,
                cl.donor_id,
                cl.template_id,
                cl.schedule_id,

                cl.whatsapp_message_id,
                cl.execution_key,

                cl.status,

                cl.sent_at,
                cl.delivered_at,
                cl.read_at,

                cl.error_message,

                cl.created_at,
                cl.updated_at,

                d.full_name AS donor_name,
                d.mobile AS donor_mobile,

                c.title AS campaign_title,

                mt.template_name,

                sm.scheduled_at

            FROM communication_logs cl

            INNER JOIN donors d
                ON cl.donor_id = d.donor_id

            INNER JOIN campaigns c
                ON cl.campaign_id = c.campaign_id

            INNER JOIN message_templates mt
                ON cl.template_id = mt.template_id

            LEFT JOIN scheduled_messages sm
                ON cl.schedule_id = sm.schedule_id

            ${whereClause}

            ORDER BY
                cl.created_at DESC,
                cl.log_id DESC

            LIMIT ? OFFSET ?
        `,
        [
            ...parameters,
            limit,
            offset
        ]
    );

    // ========================================
    // RETURN PAGINATED RESULTS
    // ========================================

    return {

        items: rows.map(formatCommunication),

        pagination: {

            page,
            limit,
            total,

            total_pages: Math.ceil(
                total / limit
            )

        }

    };

}

// ========================================
// GET COMMUNICATION BY ID
// ========================================

async function getCommunicationById(logId) {

    const [rows] = await pool.execute(
        `
            SELECT

                cl.log_id,
                cl.campaign_id,
                cl.donor_id,
                cl.template_id,
                cl.schedule_id,

                cl.whatsapp_message_id,
                cl.execution_key,

                cl.status,

                cl.sent_at,
                cl.delivered_at,
                cl.read_at,

                cl.error_message,

                cl.created_at,
                cl.updated_at,

                d.full_name AS donor_name,
                d.mobile AS donor_mobile,

                c.title AS campaign_title,

                mt.template_name,
                mt.language AS template_language,

                sm.scheduled_at,
                sm.status AS schedule_status

            FROM communication_logs cl

            INNER JOIN donors d
                ON cl.donor_id = d.donor_id

            INNER JOIN campaigns c
                ON cl.campaign_id = c.campaign_id

            INNER JOIN message_templates mt
                ON cl.template_id = mt.template_id

            LEFT JOIN scheduled_messages sm
                ON cl.schedule_id = sm.schedule_id

            WHERE cl.log_id = ?

            LIMIT 1
        `,
        [logId]
    );

    // Check whether the record exists

    if (rows.length === 0) {
        return null;
    }

    return formatCommunication(rows[0]);

}

// ========================================
// EXPORT COMMUNICATION SERVICES
// ========================================

module.exports = {
    getAllCommunications,
    getCommunicationById
};
