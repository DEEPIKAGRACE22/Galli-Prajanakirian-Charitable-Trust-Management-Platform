const authService = require('./auth.service');

const {
    loginSchema
} = require('./auth.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');

// ========================================
// ADMINISTRATOR LOGIN
// ========================================

async function login(req, res, next) {

    try {

        const result = loginSchema.safeParse(req.body);

        if (!result.success) {

            const errors = result.error.issues.map(
                issue => ({
                    field: issue.path.join('.'),
                    message: issue.message
                })
            );

            return errorResponse(
                res,
                'Invalid login details',
                'VALIDATION_ERROR',
                400,
                errors
            );
        }

        const { email, password } = result.data;

        const data = await authService.login(
            email,
            password
        );

        if (!data) {

            return errorResponse(
                res,
                'Invalid email or password',
                'INVALID_CREDENTIALS',
                401
            );
        }

        res.set('Cache-Control', 'no-store');

        return successResponse(
            res,
            'Login successful',
            data,
            200
        );

    } catch (error) {

        next(error);
    }
}

// ========================================
// ADMINISTRATOR PROFILE
// ========================================

function getProfile(req, res) {

    res.set('Cache-Control', 'no-store');

    return successResponse(
        res,
        'Administrator profile retrieved successfully',
        {
            admin: req.admin
        },
        200
    );
}

// ========================================
// ADMINISTRATOR LOGOUT
// ========================================

function logout(req, res) {

    res.set('Cache-Control', 'no-store');

    return successResponse(
        res,
        'Logout successful',
        {},
        200
    );
}

module.exports = {
    login,
    getProfile,
    logout
};