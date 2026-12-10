function successResponse(
    res,
    message,
    data = {},
    statusCode = 200
) {
    return res.status(statusCode).json({
        success: true,
        message,
        data
    });
}

function errorResponse(
    res,
    message,
    code = 'INTERNAL_ERROR',
    statusCode = 500,
    errors = []
) {
    return res.status(statusCode).json({
        success: false,
        message,
        code,
        errors
    });
}

module.exports = {
    successResponse,
    errorResponse
};