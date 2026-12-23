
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

module.exports = {
    getCampaignVisitAnalytics
};
