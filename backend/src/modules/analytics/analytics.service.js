
const { pool } = require('../../config/database');

async function getCampaignVisitAnalytics(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.campaign_id) {
        conditions.push('v.campaign_id = ?');
        params.push(filters.campaign_id);
    }

    if (filters.start_date) {
        conditions.push('v.visited_at >= ?');
        params.push(`${filters.start_date} 00:00:00`);
    }

    if (filters.end_date) {
        conditions.push(
            'v.visited_at < DATE_ADD(?, INTERVAL 1 DAY)'
        );
        params.push(`${filters.end_date} 00:00:00`);
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const [totalRows] = await pool.execute(
        `SELECT COUNT(*) AS total_visits
         FROM campaign_link_visits v
         ${whereClause}`,
        params
    );

    const [campaignRows] = await pool.execute(
        `SELECT
            c.campaign_id,
            c.title AS campaign_title,
            COUNT(v.visit_id) AS total_visits
         FROM campaign_link_visits v
         INNER JOIN campaigns c
            ON c.campaign_id = v.campaign_id
         ${whereClause}
         GROUP BY c.campaign_id, c.title
         ORDER BY total_visits DESC`,
        params
    );

    const [sourceRows] = await pool.execute(
        `SELECT
            v.source,
            COUNT(v.visit_id) AS total_visits
         FROM campaign_link_visits v
         ${whereClause}
         GROUP BY v.source
         ORDER BY total_visits DESC`,
        params
    );

    return {
        total_visits: Number(totalRows[0].total_visits),
        campaigns: campaignRows.map(row => ({
            campaign_id: row.campaign_id,
            campaign_title: row.campaign_title,
            total_visits: Number(row.total_visits)
        })),
        sources: sourceRows.map(row => ({
            source: row.source,
            total_visits: Number(row.total_visits)
        }))
    };
}

async function getAnalyticsOverview() {
    const [rows] = await pool.execute(`
        SELECT
            (SELECT COUNT(*)
             FROM donors) AS total_donors,

            (SELECT COUNT(*)
             FROM donors
             WHERE status = 'ACTIVE'
             AND consent_status = 'OPTED_IN') AS eligible_donors,

            (SELECT COUNT(*)
             FROM campaigns) AS total_campaigns,

            (SELECT COUNT(*)
             FROM campaigns
             WHERE status = 'ACTIVE') AS active_campaigns,

            (SELECT COUNT(*)
             FROM communication_logs
             WHERE status IN ('SENT', 'DELIVERED', 'READ'))
             AS messages_sent,

            (SELECT COUNT(*)
             FROM communication_logs
             WHERE status IN ('DELIVERED', 'READ'))
             AS messages_delivered,

            (SELECT COUNT(*)
             FROM communication_logs
             WHERE status = 'READ')
             AS messages_read,

            (SELECT COUNT(*)
             FROM communication_logs
             WHERE status = 'FAILED')
             AS messages_failed,

            (SELECT COUNT(*)
             FROM campaign_link_visits) AS link_visits
    `);

    const result = rows[0];

    return {
        total_donors: Number(result.total_donors),
        eligible_donors: Number(result.eligible_donors),
        total_campaigns: Number(result.total_campaigns),
        active_campaigns: Number(result.active_campaigns),
        messages_sent: Number(result.messages_sent),
        messages_delivered: Number(result.messages_delivered),
        messages_read: Number(result.messages_read),
        messages_failed: Number(result.messages_failed),
        link_visits: Number(result.link_visits)
    };
}

async function getCampaignAnalytics() {
    const [rows] = await pool.execute(`
        SELECT
            c.campaign_id,
            c.title,
            c.status,
            c.start_date,
            c.end_date,

            COALESCE(cl.total_messages, 0) AS total_messages,
            COALESCE(cl.messages_sent, 0) AS messages_sent,
            COALESCE(cl.messages_delivered, 0) AS messages_delivered,
            COALESCE(cl.messages_read, 0) AS messages_read,
            COALESCE(cl.messages_failed, 0) AS messages_failed,
            COALESCE(cl.donors_reached, 0) AS donors_reached,

            COALESCE(lv.link_visits, 0) AS link_visits

        FROM campaigns c

        LEFT JOIN (
            SELECT
                campaign_id,
                COUNT(*) AS total_messages,
                SUM(status IN ('SENT', 'DELIVERED', 'READ')) AS messages_sent,
                SUM(status IN ('DELIVERED', 'READ')) AS messages_delivered,
                SUM(status = 'READ') AS messages_read,
                SUM(status = 'FAILED') AS messages_failed,
                COUNT(DISTINCT donor_id) AS donors_reached
            FROM communication_logs
            GROUP BY campaign_id
        ) cl ON c.campaign_id = cl.campaign_id

        LEFT JOIN (
            SELECT
                campaign_id,
                COUNT(*) AS link_visits
            FROM campaign_link_visits
            GROUP BY campaign_id
        ) lv ON c.campaign_id = lv.campaign_id

        ORDER BY c.created_at DESC
    `);

    return rows.map(row => ({
        campaign_id: row.campaign_id,
        title: row.title,
        status: row.status,
        start_date: row.start_date,
        end_date: row.end_date,
        total_messages: Number(row.total_messages),
        messages_sent: Number(row.messages_sent),
        messages_delivered: Number(row.messages_delivered),
        messages_read: Number(row.messages_read),
        messages_failed: Number(row.messages_failed),
        donors_reached: Number(row.donors_reached),
        link_visits: Number(row.link_visits)
    }));
}
async function getCampaignEngagement(campaignId) {
    const [rows] = await pool.execute(
        `
        SELECT
            c.campaign_id,
            c.title,
            c.description,
            c.status,
            c.start_date,
            c.end_date,

            COUNT(DISTINCT cl.log_id) AS total_messages,

            COUNT(DISTINCT CASE
                WHEN cl.status IN ('SENT', 'DELIVERED', 'READ')
                THEN cl.log_id
            END) AS messages_sent,

            COUNT(DISTINCT CASE
                WHEN cl.status IN ('DELIVERED', 'READ')
                THEN cl.log_id
            END) AS messages_delivered,

            COUNT(DISTINCT CASE
                WHEN cl.status = 'READ'
                THEN cl.log_id
            END) AS messages_read,

            COUNT(DISTINCT CASE
                WHEN cl.status = 'FAILED'
                THEN cl.log_id
            END) AS messages_failed,

            COUNT(DISTINCT cl.donor_id) AS donors_reached,

            COUNT(DISTINCT lv.visit_id) AS link_visits

        FROM campaigns c

        LEFT JOIN communication_logs cl
            ON c.campaign_id = cl.campaign_id

        LEFT JOIN campaign_link_visits lv
            ON c.campaign_id = lv.campaign_id

        WHERE c.campaign_id = ?

        GROUP BY
            c.campaign_id,
            c.title,
            c.description,
            c.status,
            c.start_date,
            c.end_date
        `,
        [campaignId]
    );

    if (rows.length === 0) {
        return null;
    }

    const row = rows[0];

    return {
        campaign_id: row.campaign_id,
        title: row.title,
        description: row.description,
        status: row.status,
        start_date: row.start_date,
        end_date: row.end_date,
        total_messages: Number(row.total_messages),
        messages_sent: Number(row.messages_sent),
        messages_delivered: Number(row.messages_delivered),
        messages_read: Number(row.messages_read),
        messages_failed: Number(row.messages_failed),
        donors_reached: Number(row.donors_reached),
        link_visits: Number(row.link_visits)
    };
}
async function getCommunicationAnalytics() {
    const [rows] = await pool.execute(`
        SELECT
            COUNT(*) AS total_messages,

            SUM(status IN ('PENDING', 'PROCESSING'))
                AS messages_pending,

            SUM(status IN ('SENT', 'DELIVERED', 'READ'))
                AS messages_sent,

            SUM(status IN ('DELIVERED', 'READ'))
                AS messages_delivered,

            SUM(status = 'READ')
                AS messages_read,

            SUM(status = 'FAILED')
                AS messages_failed,

            SUM(status = 'SKIPPED')
                AS messages_skipped

        FROM communication_logs
    `);

    const result = rows[0];

    return {
        total_messages: Number(result.total_messages),
        messages_pending: Number(result.messages_pending),
        messages_sent: Number(result.messages_sent),
        messages_delivered: Number(result.messages_delivered),
        messages_read: Number(result.messages_read),
        messages_failed: Number(result.messages_failed),
        messages_skipped: Number(result.messages_skipped)
    };
}
module.exports = {
    getCampaignVisitAnalytics,
    getAnalyticsOverview,
    getCampaignAnalytics,
    getCampaignEngagement,
    getCommunicationAnalytics
};
