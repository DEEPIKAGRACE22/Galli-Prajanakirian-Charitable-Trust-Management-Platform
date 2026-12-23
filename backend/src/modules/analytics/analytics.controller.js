
const analyticsService = require('./analytics.service');

const {
    campaignVisitQuerySchema
} = require('./analytics.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

async function getCampaignVisitAnalytics(req, res, next) {
    try {
        const validation =
            campaignVisitQuerySchema.safeParse(req.query);

        if (!validation.success) {
            const errors = validation.error.issues.map(issue => ({
                field: issue.path.join('.'),
                message: issue.message
            }));

            return errorResponse(
                res,
                'Invalid analytics filters',
                'VALIDATION_ERROR',
                400,
                errors
            );
        }

        const result =
            await analyticsService.getCampaignVisitAnalytics(
                validation.data
            );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Campaign visit analytics retrieved successfully',
            result,
            200
        );
    } catch (error) {
        return next(error);
    }
}

async function getAnalyticsOverview(req, res, next) {
    try {
        const result =
            await analyticsService.getAnalyticsOverview();

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Analytics retrieved successfully',
            result,
            200
        );
    } catch (error) {
        return next(error);
    }
}

async function getCampaignAnalytics(req, res, next) {
    try {
        const result =
            await analyticsService.getCampaignAnalytics();

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Campaign analytics retrieved successfully',
            result,
            200
        );
    } catch (error) {
        return next(error);
    }
}
async function getCampaignEngagement(req, res, next) {
    try {
        const campaignId = Number(req.params.id);

        if (
            !Number.isInteger(campaignId) ||
            campaignId <= 0 ||
            campaignId > 4294967295
        ) {
            return errorResponse(
                res,
                'Invalid campaign ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const result =
            await analyticsService.getCampaignEngagement(campaignId);

        if (!result) {
            return errorResponse(
                res,
                'Campaign not found',
                'NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Campaign engagement retrieved successfully',
            result,
            200
        );
    } catch (error) {
        return next(error);
    }
}
async function getCommunicationAnalytics(req, res, next) {
    try {
        const result =
            await analyticsService.getCommunicationAnalytics();

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Communication analytics retrieved successfully',
            result,
            200
        );
    } catch (error) {
        return next(error);
    }
}
module.exports = {
    getCampaignVisitAnalytics,
    getAnalyticsOverview,
    getCampaignAnalytics,
    getCampaignEngagement,
    getCommunicationAnalytics
};
