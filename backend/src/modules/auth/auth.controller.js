const authService = require('./auth.service');

const tokenService = require('./token.service');

const { loginSchema } = require('./auth.validation');

const {
    successResponse,
    errorResponse
} = require('../../utils/response');


// Administrator login

async function login(req, res, next) {

    try {

        const validation = loginSchema.safeParse(
            req.body
        );

        if (!validation.success) {

            const errors = validation.error.issues.map(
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

        const result = await authService.login(

            validation.data.email,

            validation.data.password

        );

        if (!result) {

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

            result,

            200

        );

    } catch (error) {

        return next(error);

    }

}


// Retrieve administrator profile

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


// Secure administrator logout

async function logout(req, res, next) {

    try {

        await tokenService.revokeToken(

            req.auth.token,

            req.admin.admin_id,

            req.auth.expires_at

        );

        res.set('Cache-Control', 'no-store');

        return successResponse(

            res,

            'Logout successful',

            {},

            200

        );

    } catch (error) {

        return next(error);

    }

}


module.exports = {

    login,

    getProfile,

    logout

};