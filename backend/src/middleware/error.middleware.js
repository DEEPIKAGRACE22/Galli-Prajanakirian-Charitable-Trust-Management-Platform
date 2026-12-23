const { errorResponse } = require('../utils/response');

// ========================================
// NOT FOUND HANDLER
// ========================================

function notFoundHandler(req, res) {

    return errorResponse(
        res,
        'Requested endpoint not found',
        'NOT_FOUND',
        404
    );

}

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

function errorHandler(error, req, res, next) {

    if (res.headersSent) {
        return next(error);
    }

    // Log limited error information without
    // exposing sensitive donor information

    console.error('Backend error:', {
        name: error.name,
        code: error.code || 'UNKNOWN_ERROR'
    });

    // Invalid JSON request

    if (error.type === 'entity.parse.failed') {

        return errorResponse(
            res,
            'Invalid JSON request body',
            'VALIDATION_ERROR',
            400
        );

    }

    // Request payload too large

    if (error.type === 'entity.too.large') {

        return errorResponse(
            res,
            'Request body is too large',
            'PAYLOAD_TOO_LARGE',
            413
        );

    }

    // Duplicate database record

    if (error.code === 'ER_DUP_ENTRY') {

        return errorResponse(
            res,
            'A record with these details already exists',
            'DUPLICATE_RECORD',
            409
        );

    }

    // Unexpected server error

    return errorResponse(
        res,
        'An unexpected server error occurred',
        'INTERNAL_ERROR',
        500
    );

}

// ========================================
// EXPORT MIDDLEWARE
// ========================================

module.exports = {
    notFoundHandler,
    errorHandler
};