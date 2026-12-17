
const communicationService = require('./communication.service');

const {
    communicationIdSchema,
    communicationQuerySchema
} = require('./communication.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

// ========================================
// FORMAT VALIDATION ERRORS
// ========================================

function formatValidationErrors(validation) {

    return validation.error.issues.map(
        issue => ({
            field: issue.path.join('.'),
            message: issue.message
        })
    );

}

// ========================================
// GET ALL COMMUNICATIONS
// ========================================

async function getAllCommunications(req, res, next) {

    try {

        const validation =
            communicationQuerySchema.safeParse(req.query);

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid communication search or filter parameters',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(validation)
            );

        }

        const result =
            await communicationService.getAllCommunications(
                validation.data
            );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Communication history retrieved successfully',
            result,
            200
        );

    } catch (error) {

        next(error);

    }

}

// ========================================
// GET COMMUNICATION BY ID
// ========================================

async function getCommunicationById(req, res, next) {

    try {

        const validation =
            communicationIdSchema.safeParse(req.params.id);

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid communication ID',
                'VALIDATION_ERROR',
                400
            );

        }

        const communication =
            await communicationService.getCommunicationById(
                validation.data
            );

        if (!communication) {

            return errorResponse(
                res,
                'Communication record not found',
                'COMMUNICATION_NOT_FOUND',
                404
            );

        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Communication details retrieved successfully',
            { communication },
            200
        );

    } catch (error) {

        next(error);

    }

}

// ========================================
// EXPORT CONTROLLERS
// ========================================

module.exports = {
    getAllCommunications,
    getCommunicationById
};
