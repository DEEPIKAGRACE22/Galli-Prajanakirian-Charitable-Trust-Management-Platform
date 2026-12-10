const jwt = require('jsonwebtoken');

const {
    pool
} = require('../config/database');

const {
    errorResponse
} = require('../utils/response');

// ========================================
// JWT AUTHENTICATION
// ========================================

async function authenticate(req, res, next) {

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

    const token = authorization.substring(7).trim();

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
                'Session expired. Please login again.',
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

    if (
        !Number.isInteger(decoded.admin_id) ||
        decoded.admin_id <= 0
    ) {
        return errorResponse(
            res,
            'Invalid authentication token',
            'INVALID_TOKEN',
            401
        );
    }

    try {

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

        const admin = rows[0];

        if (!admin || admin.status !== 'ACTIVE') {

            return errorResponse(
                res,
                'Administrator account is unavailable',
                'UNAUTHORIZED',
                401
            );
        }

        req.admin = {
            admin_id: admin.admin_id,
            name: admin.name,
            email: admin.email,
            role: admin.role
        };

        next();

    } catch (error) {

        next(error);
    }
}

// ========================================
// ROLE-BASED AUTHORIZATION
// ========================================

function authorize(...allowedRoles) {

    return (req, res, next) => {

        if (!req.admin) {

            return errorResponse(
                res,
                'Authentication required',
                'UNAUTHORIZED',
                401
            );
        }

        if (!allowedRoles.includes(req.admin.role)) {

            return errorResponse(
                res,
                'You do not have permission to perform this action',
                'FORBIDDEN',
                403
            );
        }

        next();
    };
}

module.exports = {
    authenticate,
    authorize
};