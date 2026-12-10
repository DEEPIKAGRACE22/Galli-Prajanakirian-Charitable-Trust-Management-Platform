const {
    errorResponse
} = require('../utils/response');

function notFoundHandler(req, res) {
    return errorResponse(
        res,
        'Requested endpoint not found',
        'NOT_FOUND',
        404
    );
}

function errorHandler(err, req, res, next) {

    if (res.headersSent) {
        return next(err);
    }

    if (err.type === 'entity.parse.failed') {
        return errorResponse(
            res,
            'Invalid JSON request',
            'VALIDATION_ERROR',
            400
        );
    }

    if (err.type === 'entity.too.large') {
        return errorResponse(
            res,
            'Request body is too large',
            'PAYLOAD_TOO_LARGE',
            413
        );
    }

    if (err.code === 'ER_DUP_ENTRY') {
        return errorResponse(
            res,
            'A record with these details already exists',
            'DUPLICATE_RECORD',
            409
        );
    }

   if (process.env.NODE_ENV === 'development') {
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
} else {
    console.error('Server error:', error.code || error.name);
}

    return errorResponse(
        res,
        'An unexpected server error occurred',
        'INTERNAL_ERROR',
        500
    );
}

module.exports = {
    notFoundHandler,
    errorHandler
};