const jwt = require('jsonwebtoken');

const { pool } = require('../config/database');

const {
    errorResponse
} = require('../utils/response');

const {
    isTokenRevoked
} = require('../modules/auth/token.service');


// ========================================
// AUTHENTICATION MIDDLEWARE
// ========================================

async function authenticate(req, res, next) {

    try {

        const authHeader = req.headers.authorization;

        // Check authorization header

        if (
            !authHeader ||
            !authHeader.startsWith('Bearer ')
        ) {
            return errorResponse(
                res,
                'Authentication token is required',
                'UNAUTHORIZED',
                401
            );
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            return errorResponse(
                res,
                'Authentication token is required',
                'UNAUTHORIZED',
                401
            );
        }


        // ========================================
        // CANONICAL JWT ENCODING VALIDATION
        // ========================================

        const tokenParts = token.split('.');

        const canonicalToken =
            tokenParts.length === 3 &&
            tokenParts.every(part =>
                /^[A-Za-z0-9_-]+$/.test(part) &&
                Buffer.from(part, 'base64url')
                    .toString('base64url') === part
            );

        if (!canonicalToken) {
            return errorResponse(
                res,
                'Invalid authentication token',
                'INVALID_TOKEN',
                401
            );
        }


        // ========================================
        // VERIFY JWT SIGNATURE
        // ========================================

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


        // ========================================
        // VALIDATE TOKEN PAYLOAD
        // ========================================

        if (
            !decoded ||
            typeof decoded !== 'object' ||
            !Number.isInteger(decoded.admin_id) ||
            decoded.admin_id <= 0 ||
            decoded.admin_id > 4294967295 ||
            !Number.isSafeInteger(decoded.exp) ||
            decoded.exp <= 0
        ) {
            return errorResponse(
                res,
                'Invalid authentication token',
                'INVALID_TOKEN',
                401
            );
        }


        // ========================================
        // CHECK TOKEN REVOCATION
        // ========================================

        const revoked = await isTokenRevoked(token);

        if (revoked) {

            return errorResponse(
                res,
                'Authentication token has been revoked',
                'TOKEN_REVOKED',
                401
            );

        }


        // ========================================
        // VERIFY ADMINISTRATOR ACCOUNT
        // ========================================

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

        if (rows.length === 0) {

            return errorResponse(
                res,
                'Invalid authentication token',
                'INVALID_TOKEN',
                401
            );

        }

        const admin = rows[0];

        if (admin.status !== 'ACTIVE') {

            return errorResponse(
                res,
                'Account is inactive',
                'ACCOUNT_INACTIVE',
                401
            );

        }


        // ========================================
        // ATTACH VERIFIED ADMINISTRATOR DETAILS
        // ========================================

        req.admin = {
            admin_id: admin.admin_id,
            name: admin.name,
            email: admin.email,
            role: admin.role
        };


        // Attach verified token for secure logout

        req.auth = {
            token,
            expires_at: decoded.exp
        };

        return next();

    } catch (error) {

        return next(error);

    }

}


// ========================================
// ROLE-BASED AUTHORIZATION MIDDLEWARE
// ========================================

function authorize(...allowedRoles) {

    return (req, res, next) => {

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
                'You do not have permission to perform this action',
                'FORBIDDEN',
                403
            );

        }

        return next();

    };

}


// ========================================
// EXPORT MIDDLEWARE
// ========================================

module.exports = {
    authenticate,
    authorize
};