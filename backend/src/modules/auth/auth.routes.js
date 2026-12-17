const express = require('express');

const {
    rateLimit
} = require('express-rate-limit');

const authController = require('./auth.controller');

const {
    authenticate
} = require('../../middleware/auth.middleware');

const {
    errorResponse
} = require('../../utils/response');

const router = express.Router();

// ========================================
// LOGIN RATE LIMITER
// ========================================

const loginLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 10,

    standardHeaders: 'draft-7',

    legacyHeaders: false,

    skipSuccessfulRequests: true,

    handler: (req, res) => {

        return errorResponse(
            res,
            'Too many login attempts. Try again later.',
            'TOO_MANY_REQUESTS',
            429
        );
    }
});

// ========================================
// LOGIN ROUTE
// ========================================

router.post(
    '/login',
    loginLimiter,
    authController.login
);

// ========================================
// PROFILE ROUTE
// ========================================

router.get(
    '/me',
    authenticate,
    authController.getProfile
);

// ========================================
// LOGOUT ROUTE
// ========================================

router.post(
    '/logout',
    authenticate,
    authController.logout
);

module.exports = router;