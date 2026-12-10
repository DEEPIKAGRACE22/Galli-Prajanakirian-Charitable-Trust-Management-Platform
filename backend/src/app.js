require('dotenv').config({ quiet: true });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { pool } = require('./config/database');

const {
    successResponse,
    errorResponse
} = require('./utils/response');

const {
    notFoundHandler,
    errorHandler
} = require('./middleware/error.middleware');

// Import authentication routes
const authRoutes = require('./modules/auth/auth.routes');

const app = express();

// ========================================
// SECURITY MIDDLEWARE
// ========================================

app.disable('x-powered-by');

app.use(helmet());

// ========================================
// CORS CONFIGURATION
// ========================================

app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:4200',

    methods: [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS'
    ],

    allowedHeaders: [
        'Content-Type',
        'Authorization'
    ]
}));

// ========================================
// REQUEST BODY PARSING
// ========================================

app.use(express.json({
    limit: '100kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '100kb'
}));

// ========================================
// WELCOME API
// ========================================

app.get('/', (req, res) => {

    return successResponse(
        res,
        'Welcome to DonorConnect API',
        {
            application: 'DonorConnect',
            version: '1.0.0',
            status: 'Running'
        }
    );
});

// ========================================
// HEALTH CHECK API
// ========================================

app.get('/api/health', async (req, res) => {

    try {

        await pool.query('SELECT 1');

        return successResponse(
            res,
            'DonorConnect backend is healthy',
            {
                server: 'Running',
                database: 'Connected',
                timestamp: new Date().toISOString()
            }
        );

    } catch (error) {

        return errorResponse(
            res,
            'Database connection unavailable',
            'DATABASE_UNAVAILABLE',
            503
        );
    }
});

// ========================================
// AUTHENTICATION ROUTES
// ========================================

app.use('/api/auth', authRoutes);

// ========================================
// FUTURE MODULE ROUTES
// ========================================

// Donor management routes
// Donor group routes
// Campaign management routes
// Message template routes
// WhatsApp communication routes
// Scheduler routes
// Communication history routes
// Analytics routes
// Public campaign routes

// ========================================
// ERROR HANDLING
// ========================================

app.use(notFoundHandler);

app.use(errorHandler);

// ========================================
// EXPORT EXPRESS APPLICATION
// ========================================

module.exports = app;