const jwt = require('jsonwebtoken');

const { pool } = require('../config/database');

const { errorResponse } = require('../utils/response');

const {
    isTokenRevoked
} = require('../modules/auth/token.service');


// Authentication middleware

async function authenticate(req, res, next) {

    try {

        const authorization = req.headers.authorization;

        if (
            !authorization ||
            !authorization.startsWith('Bearer ')
        ) {

            return errorResponse(
                res,
                'Authentication token is required',
                'UNAUTHORIZED',
                401
            );

        }

        const token = authorization.slice(7).trim();

        if (!token) {

            return errorResponse(
                res,
                'Authentication token is required',
                'UNAUTHORIZED',
                401
            );

        }

        let decoded;

        try {

            decoded = jwt.verify(
                token,
                process.env.JWT_SECRET,
                {
                    algorithms: ['HS256'],
                    issuer: 'donorconnect',
                    audience: 'donorconnect-admin'
                }
            );

        } catch (error) {

            if (error.name === 'TokenExpiredError') {

                return errorResponse(
                    res,
                    'Authentication token has expired',
                    'TOKEN_EXPIRED',
                    401
                );

            }

            return errorResponse(
                res,
                'Invalid authentication token',
                'INVALID_TOKEN',
                401
            );

        }


        // Validate token payload

        if (
            !decoded ||
            !Number.isInteger(decoded.admin_id) ||
            decoded.admin_id <= 0 ||
            decoded.admin_id > 4294967295 ||
            !Number.isSafeInteger(decoded.exp)
        ) {

            return errorResponse(
                res,
                'Invalid authentication token',
                'INVALID_TOKEN',
                401
            );

        }


        // Check whether token has been revoked

        const revoked = await isTokenRevoked(token);

        if (revoked) {

            return errorResponse(
                res,
                'Authentication token has been revoked',
                'TOKEN_REVOKED',
                401
            );

        }


        // Verify administrator account

        const [rows] = await pool.execute(

            `SELECT
                admin_id,
                name,
                email,
                role,
                status
             FROM admins
             WHERE admin_id = ?
             LIMIT 1`,

            [decoded.admin_id]

        );

        if (
            rows.length === 0 ||
            rows[0].status !== 'ACTIVE'
        ) {

            return errorResponse(
                res,
                'Administrator account is unavailable',
                'UNAUTHORIZED',
                401
            );

        }

        const admin = rows[0];


        // Attach administrator details

        req.admin = {

            admin_id: admin.admin_id,

            name: admin.name,

            email: admin.email,

            role: admin.role

        };


        // Attach verified token information for secure logout

        req.auth = {

            token,

            expires_at: decoded.exp

        };

        return next();

    } catch (error) {

        return next(error);

    }

}


// Role-based authorization middleware

function authorize(...allowedRoles) {

    return function (req, res, next) {

        if (!req.admin) {

            return errorResponse(
                res,
                'Authentication is required',
                'UNAUTHORIZED',
                401
            );

        }

        if (!allowedRoles.includes(req.admin.role)) {

            return errorResponse(
                res,
                'You do not have permission to access this resource',
                'FORBIDDEN',
                403
            );

        }

        return next();

    };

}


module.exports = {

    authenticate,

    authorize

};