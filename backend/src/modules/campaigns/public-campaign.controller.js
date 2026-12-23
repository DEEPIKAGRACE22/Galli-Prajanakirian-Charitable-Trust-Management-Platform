
const publicCampaignService = require('./public-campaign.service');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

// Validate campaign ID
function validateCampaignId(id) {
    const campaignId = Number(id);

    if (
        !Number.isInteger(campaignId) ||
        campaignId <= 0 ||
        campaignId > 4294967295
    ) {
        return null;
    }

    return campaignId;
}

// GET /api/public/campaigns/:id
async function getPublicCampaign(req, res, next) {
    try {
        const campaignId = validateCampaignId(req.params.id);

        if (!campaignId) {
            return errorResponse(
                res,
                'Invalid campaign ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const campaign =
            await publicCampaignService.getPublicCampaign(campaignId);

        if (!campaign) {
            return errorResponse(
                res,
                'Public campaign not found or unavailable',
                'CAMPAIGN_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Public campaign retrieved successfully',
            { campaign },
            200
        );
    } catch (error) {
        return next(error);
    }
}

// POST /api/public/campaigns/:id/visit
async function recordCampaignVisit(req, res, next) {
    try {
        const campaignId = validateCampaignId(req.params.id);

        if (!campaignId) {
            return errorResponse(
                res,
                'Invalid campaign ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const source = req.body?.source ?? 'UNKNOWN';

        const result =
            await publicCampaignService.recordCampaignVisit(
                campaignId,
                source
            );

        if (!result) {
            return errorResponse(
                res,
                'Public campaign not found or unavailable',
                'CAMPAIGN_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Campaign visit recorded successfully',
            result,
            201
        );
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    getPublicCampaign,
    recordCampaignVisit
};
