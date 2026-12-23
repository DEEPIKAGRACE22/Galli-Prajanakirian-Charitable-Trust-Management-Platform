
const { pool } = require('../../config/database');

const {
    isApprovedDonationUrl
} = require('../../utils/donation-url');

// Get current date in Indian Standard Time
function getCurrentDate() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}

// Get publicly available campaign
async function getPublicCampaign(campaignId) {
    const today = getCurrentDate();

    const [rows] = await pool.execute(
        `SELECT
            campaign_id,
            title,
            description,
            campaign_type,
            start_date,
            end_date,
            donation_info_url
         FROM campaigns
         WHERE campaign_id = ?
           AND status = 'ACTIVE'
           AND start_date <= ?
           AND end_date >= ?
         LIMIT 1`,
        [campaignId, today, today]
    );

    if (!rows.length) {
        return null;
    }

    const campaign = rows[0];

    return {
        campaign_id: campaign.campaign_id,
        title: campaign.title,
        description: campaign.description,
        campaign_type: campaign.campaign_type,
        start_date: String(campaign.start_date).slice(0, 10),
        end_date: String(campaign.end_date).slice(0, 10),
        donation_info_url:
            campaign.donation_info_url &&
            isApprovedDonationUrl(campaign.donation_info_url)
                ? campaign.donation_info_url
                : null
    };
}

// Record a public campaign visit
async function recordCampaignVisit(campaignId, source = 'UNKNOWN') {
    const today = getCurrentDate();

    const [campaignRows] = await pool.execute(
        `SELECT campaign_id
         FROM campaigns
         WHERE campaign_id = ?
           AND status = 'ACTIVE'
           AND start_date <= ?
           AND end_date >= ?
         LIMIT 1`,
        [campaignId, today, today]
    );

    if (!campaignRows.length) {
        return null;
    }

    const allowedSources = [
        'WHATSAPP',
        'DIRECT',
        'SOCIAL',
        'EMAIL',
        'OTHER'
    ];

    const normalizedSource =
        typeof source === 'string'
            ? source.trim().toUpperCase()
            : 'UNKNOWN';

    const safeSource = allowedSources.includes(normalizedSource)
        ? normalizedSource
        : 'OTHER';

    await pool.execute(
        `INSERT INTO campaign_link_visits
            (campaign_id, source)
         VALUES (?, ?)`,
        [campaignId, safeSource]
    );

    return {
        campaign_id: campaignId,
        recorded: true
    };
}

module.exports = {
    getPublicCampaign,
    recordCampaignVisit
};
