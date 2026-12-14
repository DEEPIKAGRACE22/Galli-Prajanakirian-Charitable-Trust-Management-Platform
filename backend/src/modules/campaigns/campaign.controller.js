const campaignService = require('./campaign.service');

const {
    createCampaignSchema,
    updateCampaignSchema,
    campaignIdSchema,
    campaignQuerySchema,
    updateCampaignStatusSchema
} = require('./campaign.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

// ========================================
// FORMAT VALIDATION ERRORS
// ========================================

function formatValidationErrors(validation) {

    return validation.error.issues.map(issue => ({

        field: issue.path.join('.'),

        message: issue.message

    }));

}

// ========================================
// HANDLE CAMPAIGN BUSINESS ERRORS
// ========================================

function handleCampaignError(error, res, next) {
    if (error.code === 'UNAPPROVED_DONATION_URL') {
    return errorResponse(
        res,
        error.message,
        error.code,
        409
    );
}


    const validationErrors = [

        'INVALID_DATE_RANGE',
        'INVALID_CAMPAIGN_STATUS',
        'EMPTY_UPDATE'

    ];

    const conflictErrors = [

        'CAMPAIGN_NOT_EDITABLE',
        'INVALID_ACTIVE_CAMPAIGN_DATES',
        'INVALID_STATUS_TRANSITION',
        'CAMPAIGN_NOT_STARTED',
        'CAMPAIGN_EXPIRED'

    ];

    if (validationErrors.includes(error.code)) {

        return errorResponse(
            res,
            error.message,
            error.code,
            400
        );

    }

    if (conflictErrors.includes(error.code)) {

        return errorResponse(
            res,
            error.message,
            error.code,
            409
        );

    }

    return next(error);

}

// ========================================
// CREATE CAMPAIGN
// ========================================

async function createCampaign(req, res, next) {

    try {

        const validation =
            createCampaignSchema.safeParse(req.body);

        if (!validation.success) {

            return errorResponse(

                res,

                'Invalid campaign details',

                'VALIDATION_ERROR',

                400,

                formatValidationErrors(validation)

            );

        }

        const campaign =
            await campaignService.createCampaign(

                validation.data,

                req.admin.admin_id

            );

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Campaign created successfully',

            { campaign },

            201

        );

    } catch (error) {

        return handleCampaignError(error, res, next);

    }

}

// ========================================
// GET ALL CAMPAIGNS
// ========================================

async function getAllCampaigns(req, res, next) {

    try {

        const validation =
            campaignQuerySchema.safeParse(req.query);

        if (!validation.success) {

            return errorResponse(

                res,

                'Invalid campaign filters',

                'VALIDATION_ERROR',

                400,

                formatValidationErrors(validation)

            );

        }

        const result =
            await campaignService.getAllCampaigns(
                validation.data
            );

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Campaigns retrieved successfully',

            result,

            200

        );

    } catch (error) {

        return handleCampaignError(error, res, next);

    }

}

// ========================================
// GET INDIVIDUAL CAMPAIGN
// ========================================

async function getCampaignById(req, res, next) {

    try {

        const validation =
            campaignIdSchema.safeParse(req.params.id);

        if (!validation.success) {

            return errorResponse(

                res,

                'Invalid campaign ID',

                'VALIDATION_ERROR',

                400

            );

        }

        const campaign =
            await campaignService.getCampaignById(
                validation.data
            );

        if (!campaign) {

            return errorResponse(

                res,

                'Campaign not found',

                'CAMPAIGN_NOT_FOUND',

                404

            );

        }

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Campaign retrieved successfully',

            { campaign },

            200

        );

    } catch (error) {

        return handleCampaignError(error, res, next);

    }

}

// ========================================
// UPDATE CAMPAIGN DETAILS
// ========================================

async function updateCampaign(req, res, next) {

    try {

        const idValidation =
            campaignIdSchema.safeParse(req.params.id);

        if (!idValidation.success) {

            return errorResponse(

                res,

                'Invalid campaign ID',

                'VALIDATION_ERROR',

                400

            );

        }

        const bodyValidation =
            updateCampaignSchema.safeParse(req.body);

        if (!bodyValidation.success) {

            return errorResponse(

                res,

                'Invalid campaign update details',

                'VALIDATION_ERROR',

                400,

                formatValidationErrors(bodyValidation)

            );

        }

        const campaign =
            await campaignService.updateCampaign(

                idValidation.data,

                bodyValidation.data

            );

        if (!campaign) {

            return errorResponse(

                res,

                'Campaign not found',

                'CAMPAIGN_NOT_FOUND',

                404

            );

        }

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Campaign updated successfully',

            { campaign },

            200

        );

    } catch (error) {

        return handleCampaignError(error, res, next);

    }

}

// ========================================
// UPDATE CAMPAIGN STATUS
// ========================================

async function updateCampaignStatus(req, res, next) {

    try {

        const idValidation =
            campaignIdSchema.safeParse(req.params.id);

        if (!idValidation.success) {

            return errorResponse(

                res,

                'Invalid campaign ID',

                'VALIDATION_ERROR',

                400

            );

        }

        const bodyValidation =
            updateCampaignStatusSchema.safeParse(
                req.body
            );

        if (!bodyValidation.success) {

            return errorResponse(

                res,

                'Invalid campaign status details',

                'VALIDATION_ERROR',

                400,

                formatValidationErrors(bodyValidation)

            );

        }

        const campaign =
            await campaignService.updateCampaignStatus(

                idValidation.data,

                bodyValidation.data.status

            );

        if (!campaign) {

            return errorResponse(

                res,

                'Campaign not found',

                'CAMPAIGN_NOT_FOUND',

                404

            );

        }

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Campaign status updated successfully',

            { campaign },

            200

        );

    } catch (error) {

        return handleCampaignError(error, res, next);

    }

}

// ========================================
// EXPORT CAMPAIGN CONTROLLER
// ========================================

module.exports = {

    createCampaign,

    getAllCampaigns,

    getCampaignById,

    updateCampaign,

    updateCampaignStatus

};