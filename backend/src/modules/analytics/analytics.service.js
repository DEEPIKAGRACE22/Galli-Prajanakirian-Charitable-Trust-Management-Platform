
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

module.exports = {
    getCampaignVisitAnalytics
};
