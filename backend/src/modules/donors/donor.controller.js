const donorService = require('./donor.service');

const {
    createDonorSchema,
    donorQuerySchema,
    donorIdSchema,
    updateDonorSchema,
    donorStatusSchema,
    donorConsentSchema
} = require('./donor.validation');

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
// CREATE DONOR
// ========================================

async function createDonor(req, res, next) {

    try {

        const validation =
            createDonorSchema.safeParse(req.body);

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid donor details',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(validation)
            );
        }

        const donor = await donorService.createDonor(
            validation.data,
            req.admin.admin_id
        );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor registered successfully',
            { donor },
            201
        );

    } catch (error) {

        if (error.code === 'DUPLICATE_MOBILE') {

            return errorResponse(
                res,
                error.message,
                'DUPLICATE_MOBILE',
                409
            );
        }

        next(error);
    }
}

// ========================================
// GET ALL DONORS
// ========================================

async function getAllDonors(req, res, next) {

    try {

        const validation =
            donorQuerySchema.safeParse(req.query);

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid search or filter parameters',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(validation)
            );
        }

        const result =
            await donorService.getAllDonors(
                validation.data
            );

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donors retrieved successfully',
            result,
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// GET INDIVIDUAL DONOR
// ========================================

async function getDonorById(req, res, next) {

    try {

        const validation =
            donorIdSchema.safeParse(req.params.id);

        if (!validation.success) {

            return errorResponse(
                res,
                'Invalid donor ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const donor =
            await donorService.getDonorById(
                validation.data
            );

        if (!donor) {

            return errorResponse(
                res,
                'Donor not found',
                'DONOR_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor details retrieved successfully',
            { donor },
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// UPDATE DONOR
// ========================================

async function updateDonor(req, res, next) {

    try {

        const idValidation =
            donorIdSchema.safeParse(req.params.id);

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid donor ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const bodyValidation =
            updateDonorSchema.safeParse(req.body);

        if (!bodyValidation.success) {

            return errorResponse(
                res,
                'Invalid donor update details',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(bodyValidation)
            );
        }

        const donor = await donorService.updateDonor(
            idValidation.data,
            bodyValidation.data
        );

        if (!donor) {

            return errorResponse(
                res,
                'Donor not found',
                'DONOR_NOT_FOUND',
                404
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Donor updated successfully',
            { donor },
            200
        );

    } catch (error) {

        if (
            error.code === 'DUPLICATE_MOBILE' ||
            error.code === 'OPTED_OUT_MOBILE_CHANGE'
        ) {

            return errorResponse(
                res,
                error.message,
                error.code,
                409
            );
        }

        next(error);
    }
}

// ========================================
// UPDATE DONOR STATUS
// ========================================

async function updateDonorStatus(req, res, next) {

    try {

        const idValidation =
            donorIdSchema.safeParse(req.params.id);

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid donor ID',
                'VALIDATION_ERROR',
                400
            );
        }

        const bodyValidation =
            donorStatusSchema.safeParse(req.body);

        if (!bodyValidation.success) {

            return errorResponse(
                res,
                'Invalid donor status',
                'VALIDATION_ERROR',
                400,
                formatValidationErrors(bodyValidation)
            );
        }

        const donor =
            await donorService.updateDonorStatus(
                idValidation.data,
                bodyValidation.data.status
            );

        if (!donor) {

            return errorResponse(
                res,
                'Donor not found',
                'DONOR_NOT_FOUND',
                404
            );
        }

        const message = donor.status === 'ACTIVE'
            ? 'Donor activated successfully'
            : 'Donor deactivated successfully';

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            message,
            { donor },
            200
        );

    } catch (error) {

        next(error);
    }
}
// ========================================
// UPDATE DONOR CONSENT
// ========================================

async function updateDonorConsent(req, res, next) {

    try {

        const idValidation = donorIdSchema.safeParse(
            req.params.id
        );

        if (!idValidation.success) {

            return errorResponse(
                res,
                'Invalid donor ID',
                'VALIDATION_ERROR',
                400
            );

        }

        const bodyValidation = donorConsentSchema.safeParse(
            req.body
        );

        if (!bodyValidation.success) {

            return errorResponse(
                res,
                'Invalid consent details',
                'VALIDATION_ERROR',
                400,
                bodyValidation.error.issues.map(issue => ({
                    field: issue.path.join('.'),
                    message: issue.message
                }))
            );

        }

        const donor = await donorService.updateDonorConsent(
            idValidation.data,
            bodyValidation.data
        );

        if (!donor) {

            return errorResponse(
                res,
                'Donor not found',
                'DONOR_NOT_FOUND',
                404
            );

        }

        const message =
            donor.consent_status === 'OPTED_IN'
                ? 'Donor consent recorded successfully'
                : 'Donor opted out successfully';

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            message,
            { donor },
            200
        );

    } catch (error) {

        if (
            error.code === 'CONSENT_REQUIRED' ||
            error.code === 'INVALID_CONSENT_STATUS'
        ) {

            return errorResponse(
                res,
                error.message,
                error.code,
                400
            );

        }

        if (
            error.code === 'RECONSENT_REQUIRED' ||
            error.code === 'FRESH_CONSENT_REQUIRED'
        ) {

            return errorResponse(
                res,
                error.message,
                error.code,
                409
            );

        }

        next(error);

    }

}
// ========================================
// EXPORT CONTROLLERS
// ========================================

module.exports = {
    createDonor,
    getAllDonors,
    getDonorById,
    updateDonor,
    updateDonorStatus,
    updateDonorConsent
};